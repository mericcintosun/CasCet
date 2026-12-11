"""
Call a paid MCP tool on a CasCet gateway from Python and pay its x402 price.

    CASCET_KEY_PATH=tools/e2e/keys/agent.pem \\
    CASCET_ALLOWED_PAYTO=00<seller account hash> \\
    CASCET_ALLOWED_ASSETS=hash-<CEP-18 package hash> \\
    CASCET_MAX_PER_CALL=1000000000 CASCET_MAX_SESSION=5000000000 \\
    clients/python/venv/bin/python clients/python/example_gateway.py \\
        http://127.0.0.1:4402/mcp get_cspr_market_data '{}'

It reads the same environment variables as `npx -y @cascet/cli@0.1.1 connect`:
CASCET_NETWORK (comma list, default casper:casper-test), CASCET_ALLOWED_PAYTO
and CASCET_ALLOWED_ASSETS (required unless CASCET_ALLOW_ANY_SELLER=1),
CASCET_PREFER_STYLES (optional: legacy-amount, cep3009-value in order of
preference), CASCET_MAX_PER_CALL and CASCET_MAX_SESSION in raw token units
(required unless CASCET_ALLOW_UNLIMITED_BUDGET=1) and CASCET_TIMEOUT_MS
(deadline per call, default 200000 as for `cascet connect`: a paid call
includes the on-chain settlement). The gateway runs the tool and settles the
payment through its facilitator; the settlement comes back in PAYMENT-RESPONSE.

Exit status: 0 the call succeeded; 1 it did not (a refusal before anything was
signed, an unreachable gateway, a rejected payment, an error answer); 2 invalid
options or settings; 3 outcome unknown: the payment was authorized but no
verdict came back (the deadline passed, the connection broke, a server or proxy
error, or the gateway's own "settlement unknown" answer), and it may still
settle. Check the payer's token balance before running again then: a re-run
signs a new authorization and can pay twice.

To pay in one of the two tokens a CasCet gateway may offer, name it instead of
its package hash: `--asset legacy` (CX402, CasCet's test token, testnet only; it has no
value and is not Wrapped CSPR) or `--asset wcspr` (the official Wrapped CSPR,
on testnet and mainnet). It replaces CASCET_ALLOWED_ASSETS (CASCET_ASSET does
the same), so the client pays in that token or not at all:

    CASCET_KEY_PATH=tools/e2e/keys/agent.pem CASCET_ALLOWED_PAYTO=00<seller account hash> \\
    CASCET_MAX_PER_CALL=1000000000 CASCET_MAX_SESSION=5000000000 \\
    clients/python/venv/bin/python clients/python/example_gateway.py --asset wcspr \\
        http://127.0.0.1:4402/mcp get_cspr_market_data '{}'
"""
from __future__ import annotations

import argparse
import json
import os
import sys
from typing import Any, Dict, List, Mapping, Optional, Sequence

import requests

from cascet_x402 import (
    DEFAULT_NETWORKS,
    HEADER_CASCET_PAYMENT_ID,
    NETWORK_CASPER_MAINNET,
    NETWORK_CASPER_TESTNET,
    PayingClient,
    PaymentAborted,
    ProtocolError,
    parse_payment_required,
    parse_payment_response,
)

#: The payment was authorized but no answer came back: the gateway may still settle it.
EXIT_OUTCOME_UNKNOWN = 3
#: The JSON-RPC error a CasCet gateway answers when it cannot tell whether a settlement went through.
RPC_SETTLEMENT_UNKNOWN = -32003

#: Package hashes of the tokens --asset names, by network. CX402 is a testnet
#: token: on mainnet the only payment token is the official Wrapped CSPR.
ASSETS: Dict[str, Dict[str, str]] = {
    "legacy": {  # CX402, CasCet's test token (the CasCet X402 Token contract, legacy-amount)
        NETWORK_CASPER_TESTNET: "cb65a928f8e1b7ce172bddd075c10dd0de8bcfd9cf808c799fd409766a1735c3",
    },
    "wcspr": {  # the official Wrapped CSPR (WCSPR, cep3009-value)
        NETWORK_CASPER_TESTNET: "3d80df21ba4ee4d66a2a1f60c32570dd5685e4b279f6538162a5fd1314847c1e",
        NETWORK_CASPER_MAINNET: "8df5d26790e18cf0404502c62ce5dc9025800ad6975c97466e20506c39c505b6",
    },
}


def allowed_assets_for(asset: str, network_list: Optional[str]) -> List[str]:
    """The CASCET_ALLOWED_ASSETS entries for `asset` (legacy or wcspr) on the networks of `network_list` (CASCET_NETWORK)."""
    name = asset.strip().lower()
    if name not in ASSETS:
        raise ValueError(f"asset must be one of {', '.join(ASSETS)}, got {asset!r}")
    networks = [n.strip() for n in (network_list or "").split(",") if n.strip()] or list(DEFAULT_NETWORKS)
    hashes = [ASSETS[name][network] for network in dict.fromkeys(networks) if network in ASSETS[name]]
    if not hashes and name == "legacy" and NETWORK_CASPER_MAINNET in networks:
        raise ValueError(
            "--asset legacy is CX402, CasCet's testnet-only test token: "
            "use --asset wcspr to pay in the official Wrapped CSPR on casper:casper"
        )
    if not hashes:
        raise ValueError(
            f"asset {name} is only set up on {', '.join(ASSETS[name])}, and CASCET_NETWORK is {', '.join(networks)}"
        )
    return [f"hash-{package_hash}" for package_hash in hashes]


def client_environment(asset: Optional[str], env: Mapping[str, str]) -> Dict[str, str]:
    """The environment for PayingClient.from_env, with CASCET_ALLOWED_ASSETS set from `asset` when one is named."""
    out = dict(env)
    asset = asset or (env.get("CASCET_ASSET") or "").strip() or None
    if asset is not None:
        out["CASCET_ALLOWED_ASSETS"] = ",".join(allowed_assets_for(asset, env.get("CASCET_NETWORK")))
    return out


def shown(value: Any, limit: int = 300) -> str:
    """
    Text from the gateway, fit for the terminal: control characters (C0, DEL,
    C1), line separators and bidirectional-text controls escaped, and at most
    `limit` characters, so that it cannot clear the screen, fake a line or
    reorder what is printed. A value that is not text is shown as its repr.
    """
    text = value if isinstance(value, str) else repr(value)
    text = "".join(ch if ch.isprintable() else ascii(ch)[1:-1] for ch in text)
    return text if len(text) <= limit else text[: limit - 3] + "..."


def on_payment(info: Dict[str, str]) -> None:
    style = f" ({info['authorization_style']})" if "authorization_style" in info else ""
    print(f"[python] authorized {info['amount_raw']} raw units of {info['asset'][:10]}...{style} "
          f"-> {info['pay_to'][:12]}... on {info['network']}", file=sys.stderr)


def main(argv: Optional[Sequence[str]] = None, env: Optional[Mapping[str, str]] = None) -> int:
    env = os.environ if env is None else env
    parser = argparse.ArgumentParser(prog="example_gateway.py", description="Call a paid MCP tool and pay its x402 price.")
    parser.add_argument("url", help="the gateway's MCP endpoint, e.g. http://127.0.0.1:4402/mcp")
    parser.add_argument("tool", help="the tool to call")
    parser.add_argument("arguments", nargs="?", default="{}", help="the tool's arguments as JSON (default {})")
    parser.add_argument("--asset", help="pay only in this token: legacy or wcspr (replaces CASCET_ALLOWED_ASSETS)")
    try:
        args = parser.parse_args(argv)
    except SystemExit as exc:  # argparse already printed the usage
        return 2 if exc.code else 0
    try:
        arguments = json.loads(args.arguments)
    except json.JSONDecodeError as exc:
        print(f"arguments must be JSON: {exc}", file=sys.stderr)
        return 2

    authorized: List[Dict[str, str]] = []

    def record_payment(info: Dict[str, str]) -> None:
        authorized.append(info)
        on_payment(info)

    try:
        client = PayingClient.from_env(client_environment(args.asset, env), on_payment=record_payment)
    except (ValueError, OSError, TypeError) as exc:  # TypeError: an encrypted PEM (no password given)
        print(f"configuration error: {exc}", file=sys.stderr)
        return 2

    body = {"jsonrpc": "2.0", "id": 1, "method": "tools/call", "params": {"name": args.tool, "arguments": arguments}}
    with client:
        try:
            response = client.post(args.url, json=body, headers={"accept": "application/json"})
        except PaymentAborted as exc:
            print(exc, file=sys.stderr)
            return 1
        except ProtocolError as exc:
            print(f"the gateway sent an invalid x402 challenge: {shown(str(exc))}", file=sys.stderr)
            return 1
        except requests.exceptions.RequestException as exc:
            if authorized:
                # The paid retry may have reached the gateway, which settles the payment before it answers.
                print(
                    f"no answer from the gateway at {args.url} after the payment was authorized "
                    f"({type(exc).__name__}: {shown(str(exc))}). The payment may still settle: check the payer's "
                    "token balance before running this again, as a re-run signs a new authorization and can pay twice.",
                    file=sys.stderr,
                )
                return EXIT_OUTCOME_UNKNOWN
            if isinstance(exc, requests.exceptions.Timeout):
                print(f"gateway at {args.url} did not answer in time: {shown(str(exc))}", file=sys.stderr)
            else:
                print(f"gateway unreachable at {args.url}: {shown(str(exc))}", file=sys.stderr)
            return 1

    # Everything below the gateway sent: shown() escapes it before it reaches the terminal.
    if response.is_redirect:
        print(f"the gateway answered with a redirect to {shown(response.headers.get('location'))}; CasCet never "
              "follows redirects (the payment header must not reach another origin). Use the final gateway URL.",
              file=sys.stderr)
        return 1
    if response.status_code == 402:
        try:
            reason = parse_payment_required(response).get("error")
        except ProtocolError:
            reason = None
        print(f"payment rejected by the gateway: {shown(reason) if reason else 'no reason given'}", file=sys.stderr)
        return 1
    try:
        settlement = parse_payment_response(response)
    except ProtocolError as exc:
        print(f"invalid PAYMENT-RESPONSE: {shown(str(exc))}", file=sys.stderr)
        return 1
    if settlement:
        print(f"[python] settled: tx={shown(settlement.get('transaction'))} payer={shown(settlement.get('payer'))} "
              f"payment-id={shown(response.headers.get(HEADER_CASCET_PAYMENT_ID))}", file=sys.stderr)
    try:
        answer = response.json()
        print(json.dumps(answer, indent=2))  # ensure_ascii: every control character comes out escaped
    except ValueError:
        answer = None
        print(f"HTTP {response.status_code}: {shown(response.text[:500], 500)}")
    error = answer.get("error") if isinstance(answer, dict) else None
    # A signed payment and no verdict: the gateway's own "settlement unknown" answer (HTTP 200), or a server
    # or proxy error that may have come after the gateway received the payment.
    if authorized and (response.status_code >= 500 or (isinstance(error, dict) and error.get("code") == RPC_SETTLEMENT_UNKNOWN)):
        print(
            f"the gateway answered {response.status_code} after the payment was authorized, without saying it settled. "
            "The payment may still settle: check the payer's token balance before running this again, as a re-run "
            "signs a new authorization and can pay twice.",
            file=sys.stderr,
        )
        return EXIT_OUTCOME_UNKNOWN
    return 0 if response.ok and answer is not None and error is None else 1


if __name__ == "__main__":
    sys.exit(main())
