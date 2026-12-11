/**
 * Recorded, read-only answers of a Casper mainnet node about the official
 * Wrapped CSPR (hash-8df5d267…), used as fixtures of probe-mainnet-wcspr.
 *
 * Recorded on 2026-12-11 from https://node.mainnet.casper.network/rpc
 * (info_get_status, query_global_state, state_get_dictionary_item) at block
 * 9872233, state root cda84aca…. Trimmed: merkle proofs and the node status's
 * peers are removed, the contract wasm (334,419 bytes, sha256 89461d73…) is
 * not kept. Everything else is verbatim.
 */

export const MAINNET_WCSPR_CONTRACT_HASH = "aeda05e72070084e21677852d6b45e1a2c892f0884fb1c04cbfc62ba53d9fad1";

/** info_get_status (trimmed). */
export const mainnetStatus = {
  "api_version": "2.0.0",
  "chainspec_name": "casper",
  "build_version": "2.2.4-37153d5",
  "protocol_version": "2.2.4",
  "last_added_block_info": {
    "hash": "22708ac4292ff15c0e4f9d7bf233f97a2980ef11815ee463701644dccca124f3",
    "timestamp": "2026-12-11T01:10:12.554Z",
    "era_id": 24892,
    "height": 9872233,
    "state_root_hash": "cda84acaa14093c214b5c61fea65c8f9088590964d5b5d18b2c02eb4a7ad4b2a",
    "creator": "01db6863a2eddd289e74e0674d659fa34ff748d90e40778cce751dcd2dc01414b2"
  }
};

/** query_global_state hash-8df5d267…: the ContractPackage. */
export const mainnetWcsprPackage = {
  "access_key": "uref-b8417e7e0a62684ec66c122a596b52edc2628babd7bfee25bb7738f06b03b3c0-007",
  "versions": [
    {
      "protocol_version_major": 2,
      "contract_version": 1,
      "contract_hash": "contract-10ceb05e03cf7b7b7671666409d3860b988d594c0afc4ae879869da16a461c7b"
    },
    {
      "protocol_version_major": 2,
      "contract_version": 2,
      "contract_hash": "contract-0a6ce58b63318172fe5d3901b7549b98f2915b6ddb9e40802578fc37ca8a4d6b"
    },
    {
      "protocol_version_major": 2,
      "contract_version": 3,
      "contract_hash": "contract-aeda05e72070084e21677852d6b45e1a2c892f0884fb1c04cbfc62ba53d9fad1"
    }
  ],
  "disabled_versions": [
    [
      2,
      1
    ],
    [
      2,
      2
    ]
  ],
  "groups": [
    {
      "group_name": "constructor_group",
      "group_users": []
    },
    {
      "group_name": "upgrader_group",
      "group_users": []
    }
  ],
  "lock_status": "Unlocked"
};

/** query_global_state hash-<latest contract>: the Contract (contract version 3). */
export const mainnetWcsprContract = {
  "contract_package_hash": "contract-package-8df5d26790e18cf0404502c62ce5dc9025800ad6975c97466e20506c39c505b6",
  "contract_wasm_hash": "contract-wasm-b68c11bb12be1d301a45459d53e92454da665a5892a43b48caa6f936f99083f1",
  "protocol_version": "2.2.2",
  "named_keys": [
    {"name": "__contract_main_purse", "key": "uref-da9be6d3af0dcd0e7efab4508f20ef8b90dc90362be18e626f26fa1bdd603fa0-007"},
    {"name": "__events", "key": "uref-62d8eb3b42250b6d4c69d8ea330a72d694e9ae847cc505a14ad71484caa40925-007"},
    {"name": "__events_ces_version", "key": "uref-1b636ed4fe3411605f730ddeff5c0d73e6266c3543388aa22b6878363580adaa-007"},
    {"name": "__events_length", "key": "uref-c8c977b6d93a23a59805ce1435a4d2712f460a6bec548fd1d85a2f7fa02b464a-007"},
    {"name": "__events_schema", "key": "uref-63c4f27e8879d5ba9337c6b99a87b2bac39443201f3e7ded6faad895093fcd11-007"},
    {"name": "allowances", "key": "uref-24d6f5d48863d1ba38f7f9c6dcfca1d116d2ceec6500073c2cfdb0cb7733d7e9-007"},
    {"name": "balances", "key": "uref-2076f9fd891ebeb240249d33376088f03e5a343597bc5f9fc00a42e8de5bd783-007"},
    {"name": "chain_name", "key": "uref-9a07da4f081c5236815b11360c3f1475ea960a61c4bd9fb29ef85432d91f95a4-007"},
    {"name": "decimals", "key": "uref-d7cc4f69739cd4bfba2266ec8d85aa0d059f9776287ea75367edd614722559d0-007"},
    {"name": "name", "key": "uref-9c1424d6106041755e2064a30eceb0ad2b93fdf4bd63d52fcfb676a15cdf0969-007"},
    {"name": "state", "key": "uref-da18349d77d5bcdbc60a25b822c15d0c050e2ddd8a87f29f1338047fb8c33b0a-007"},
    {"name": "symbol", "key": "uref-264eef8092e787a57835ba3e65aafa728b87e0aad09b2093f405b696676dacc3-007"},
    {"name": "total_supply", "key": "uref-a279a70208523e04f6e8b4c9f3fcfaa486f71ca8cf97fa6a2ef7cc1ca64350ce-007"},
    {"name": "used_nonces", "key": "uref-ae39da06fe5e8457fb56d6f0a30c4b7d4acb59a0bf901bd982c8ef58c0b7d698-007"}
  ],
  "entry_points": [
    {"name": "allowance", "args": [{"name": "owner", "cl_type": "Key"}, {"name": "spender", "cl_type": "Key"}], "ret": "U256", "access": "Public", "entry_point_type": "Called"},
    {"name": "approve", "args": [{"name": "spender", "cl_type": "Key"}, {"name": "amount", "cl_type": "U256"}], "ret": "Unit", "access": "Public", "entry_point_type": "Called"},
    {"name": "authorization_state", "args": [{"name": "authorizer", "cl_type": "Key"}, {"name": "nonce", "cl_type": {"List": "U8"}}], "ret": "Bool", "access": "Public", "entry_point_type": "Called"},
    {"name": "balance_of", "args": [{"name": "address", "cl_type": "Key"}], "ret": "U256", "access": "Public", "entry_point_type": "Called"},
    {"name": "cancel_authorization", "args": [{"name": "authorizer", "cl_type": "Key"}, {"name": "nonce", "cl_type": {"List": "U8"}}, {"name": "public_key", "cl_type": "PublicKey"}, {"name": "signature", "cl_type": {"List": "U8"}}], "ret": "Unit", "access": "Public", "entry_point_type": "Called"},
    {"name": "decimals", "args": [], "ret": "U8", "access": "Public", "entry_point_type": "Called"},
    {"name": "decrease_allowance", "args": [{"name": "spender", "cl_type": "Key"}, {"name": "decr_by", "cl_type": "U256"}], "ret": "Unit", "access": "Public", "entry_point_type": "Called"},
    {"name": "deposit", "args": [], "ret": "Unit", "access": "Public", "entry_point_type": "Called"},
    {"name": "increase_allowance", "args": [{"name": "spender", "cl_type": "Key"}, {"name": "inc_by", "cl_type": "U256"}], "ret": "Unit", "access": "Public", "entry_point_type": "Called"},
    {"name": "init", "args": [{"name": "chain_name", "cl_type": "String"}], "ret": "Unit", "access": {"Groups": ["constructor_group"]}, "entry_point_type": "Called"},
    {"name": "migrate_events", "args": [{"name": "schemas", "cl_type": "Any"}], "ret": "Unit", "access": {"Groups": ["upgrader_group"]}, "entry_point_type": "Called"},
    {"name": "name", "args": [], "ret": "String", "access": "Public", "entry_point_type": "Called"},
    {"name": "receive_with_authorization", "args": [{"name": "from", "cl_type": "Key"}, {"name": "to", "cl_type": "Key"}, {"name": "value", "cl_type": "U256"}, {"name": "valid_after", "cl_type": "U64"}, {"name": "valid_before", "cl_type": "U64"}, {"name": "nonce", "cl_type": {"List": "U8"}}, {"name": "public_key", "cl_type": "PublicKey"}, {"name": "signature", "cl_type": {"List": "U8"}}], "ret": "Unit", "access": "Public", "entry_point_type": "Called"},
    {"name": "symbol", "args": [], "ret": "String", "access": "Public", "entry_point_type": "Called"},
    {"name": "total_supply", "args": [], "ret": "U256", "access": "Public", "entry_point_type": "Called"},
    {"name": "transfer", "args": [{"name": "recipient", "cl_type": "Key"}, {"name": "amount", "cl_type": "U256"}], "ret": "Unit", "access": "Public", "entry_point_type": "Called"},
    {"name": "transfer_from", "args": [{"name": "owner", "cl_type": "Key"}, {"name": "recipient", "cl_type": "Key"}, {"name": "amount", "cl_type": "U256"}], "ret": "Unit", "access": "Public", "entry_point_type": "Called"},
    {"name": "transfer_with_authorization", "args": [{"name": "from", "cl_type": "Key"}, {"name": "to", "cl_type": "Key"}, {"name": "value", "cl_type": "U256"}, {"name": "valid_after", "cl_type": "U64"}, {"name": "valid_before", "cl_type": "U64"}, {"name": "nonce", "cl_type": {"List": "U8"}}, {"name": "public_key", "cl_type": "PublicKey"}, {"name": "signature", "cl_type": {"List": "U8"}}], "ret": "Unit", "access": "Public", "entry_point_type": "Called"},
    {"name": "upgrade", "args": [{"name": "chain_name", "cl_type": "String"}], "ret": "Unit", "access": {"Groups": ["upgrader_group"]}, "entry_point_type": "Called"},
    {"name": "withdraw", "args": [{"name": "amount", "cl_type": "U256"}], "ret": "Unit", "access": "Public", "entry_point_type": "Called"},
    {"name": "withdraw_to", "args": [{"name": "recipient", "cl_type": "Key"}, {"name": "amount", "cl_type": "U256"}], "ret": "Unit", "access": "Public", "entry_point_type": "Called"}
  ]
};

/** query_global_state hash-<contract> with path [<named key>]: the CLValues. */
export const mainnetWcsprNamedValues = {
  "name": {
    "cl_type": "String",
    "bytes": "0c000000577261707065642043535052",
    "parsed": "Wrapped CSPR"
  },
  "symbol": {
    "cl_type": "String",
    "bytes": "050000005743535052",
    "parsed": "WCSPR"
  },
  "decimals": {
    "cl_type": "U8",
    "bytes": "09",
    "parsed": 9
  },
  "chain_name": {
    "cl_type": "String",
    "bytes": "0d0000006361737065723a636173706572",
    "parsed": "casper:casper"
  },
  "total_supply": {
    "cl_type": "U256",
    "bytes": "07fb24199c2e800d",
    "parsed": "3800112372983035"
  },
  "__events_ces_version": {
    "cl_type": "String",
    "bytes": "03000000312e31",
    "parsed": "1.1"
  },
  "__events_length": {
    "cl_type": "U32",
    "bytes": "a1840900",
    "parsed": 623777
  },
  "__events_schema": {
    "cl_type": {
      "Map": {
        "key": "String",
        "value": {
          "List": {
            "Tuple2": [
              "String",
              "Any"
            ]
          }
        }
      }
    },
    "bytes": "0b00000015000000417574686f72697a6174696f6e43616e63656c6564020000000a000000617574686f72697a65720b050000006e6f6e63650e0311000000417574686f72697a6174696f6e55736564020000000a000000617574686f72697a65720b050000006e6f6e63650e03040000004275726e02000000050000006f776e65720b06000000616d6f756e7407110000004465637265617365416c6c6f77616e636504000000050000006f776e65720b070000007370656e6465720b09000000616c6c6f77616e63650707000000646563725f627907070000004465706f73697402000000070000006163636f756e740b0500000076616c75650711000000496e637265617365416c6c6f77616e636504000000050000006f776e65720b070000007370656e6465720b09000000616c6c6f77616e63650706000000696e635f627907040000004d696e740200000009000000726563697069656e740b06000000616d6f756e74070c000000536574416c6c6f77616e636503000000050000006f776e65720b070000007370656e6465720b09000000616c6c6f77616e636507080000005472616e73666572030000000600000073656e6465720b09000000726563697069656e740b06000000616d6f756e74070c0000005472616e7366657246726f6d04000000070000007370656e6465720b050000006f776e65720b09000000726563697069656e740b06000000616d6f756e74070a0000005769746864726177616c02000000070000006163636f756e740b0500000076616c756507",
    "parsed": null
  }
};

/** state_get_dictionary_item __events/<index>: the CLValue bytes of a few CES events (the first ones, and the latest at block 9872233). */
export const mainnetWcsprEvents: Readonly<Record<number, string>> = {
  0: "300000000a0000006576656e745f4d696e74001ef371ec8f3626883a90a68c400672df0e988c0f76e7fd28beedfdb283a05bd400",
  1: "330000000d0000006576656e745f4465706f736974001ef371ec8f3626883a90a68c400672df0e988c0f76e7fd28beedfdb283a05bd400",
  87: "350000000a0000006576656e745f4d696e740065cccce15b39fb90aecaf82281e1fc9aa7f5e26a56e3211cfb299ea62be41c740500f2052a01",
  88: "380000000d0000006576656e745f4465706f7369740065cccce15b39fb90aecaf82281e1fc9aa7f5e26a56e3211cfb299ea62be41c740500f2052a01",
  623773: "3b000000100000006576656e745f5769746864726177616c011dbac65585475fec53e5b1f9110923c8d232921702097e83105b36751d68218605f76b643b14",
  623774: "5a0000000e0000006576656e745f5472616e736665720199227bb4082ce12f9198651c7eec88dbdb290030da1dfe17cef487bd7d2fe68b011dbac65585475fec53e5b1f9110923c8d232921702097e83105b36751d68218605be2f745a0e",
  623775: "350000000a0000006576656e745f4275726e011dbac65585475fec53e5b1f9110923c8d232921702097e83105b36751d68218605be2f745a0e",
  623776: "3b000000100000006576656e745f5769746864726177616c011dbac65585475fec53e5b1f9110923c8d232921702097e83105b36751d68218605be2f745a0e",
};

/** query_global_state dictionary-<balances entry>: the CLValues of two accounts the first events credit (#0 Mint, #87 Mint). */
export const mainnetWcsprBalances: Readonly<Record<string, { cl_type: string; bytes: string; parsed: string }>> = {
  "1ef371ec8f3626883a90a68c400672df0e988c0f76e7fd28beedfdb283a05bd4": {
    "cl_type": "U256",
    "bytes": "061e092a540504",
    "parsed": "4420933388574"
  },
  "65cccce15b39fb90aecaf82281e1fc9aa7f5e26a56e3211cfb299ea62be41c74": {
    "cl_type": "U256",
    "bytes": "0500f2052a01",
    "parsed": "5000000000"
  }
};

/** state_get_dictionary_item by balances URef and item key for account-hash-65cccce1…: the node's own derivation. */
export const mainnetHolderByNode = {
  "dictionary_key": "dictionary-a5bbc8b113e570dddf73174c6fe764245b79e116d41fb8ab66d8f0161421357e",
  "stored_value": {
    "CLValue": {
      "cl_type": "U256",
      "bytes": "0500f2052a01",
      "parsed": "5000000000"
    }
  }
};
