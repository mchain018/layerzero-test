import { createLogger } from '@layerzerolabs/io-devtools'
import { EndpointId } from '@layerzerolabs/lz-definitions'
import { ExecutorOptionType } from '@layerzerolabs/lz-v2-utilities'
import { IMetadata, TwoWayConfig, defaultFetchMetadata, generateConnectionsConfig } from '@layerzerolabs/metadata-tools'
import { OAppEnforcedOption } from '@layerzerolabs/toolbox-hardhat'
import { getOftStoreAddress } from './tasks/solana'

const logger = createLogger()

const solanaContract: OmniPointHardhat = {
  eid: EndpointId.SOLANA_V2_TESTNET,
  address: getOftStoreAddress(EndpointId.SOLANA_V2_TESTNET),
};

const fujiContract: OmniPointHardhat = {
  eid: EndpointId.AVALANCHE_V2_TESTNET,
  contractName: 'MyOFT',
};

const optimismContract: OmniPointHardhat = {
  eid: EndpointId.OPTSEP_V2_TESTNET,
  contractName: 'MyOFT',
};

const amoyContract: OmniPointHardhat = {
  eid: EndpointId.AMOY_V2_TESTNET,
  contractName: 'MyOFT',
};

const baseContract: OmniPointHardhat = {
  eid: EndpointId.BASESEP_V2_TESTNET,
  contractName: 'MyOFT',
};

const arbitrumContract: OmniPointHardhat = {
  eid: EndpointId.ARBSEP_V2_TESTNET,
  contractName: 'MyOFT',
};
const sepoliaContract: OmniPointHardhat = {
  eid: EndpointId.SEPOLIA_V2_TESTNET,
  contractName: 'MyOFT',
};

const EVM_ENFORCED_OPTIONS: OAppEnforcedOption[] = [
  {
    msgType: 1,
    optionType: ExecutorOptionType.LZ_RECEIVE,
    gas: 100000,
    value: 0,
  },
]

const CU_LIMIT = 200000 // This represents the CU limit for executing the `lz_receive` function on Solana.
const SPL_TOKEN_ACCOUNT_RENT_VALUE = 2039280 // This figure represents lamports (https://solana.com/docs/references/terminology#lamport) on Solana. Read below for more details.

const SOLANA_ENFORCED_OPTIONS: OAppEnforcedOption[] = [
    {
        msgType: 1,
        optionType: ExecutorOptionType.LZ_RECEIVE,
        gas: CU_LIMIT,
        value: SPL_TOKEN_ACCOUNT_RENT_VALUE,
    },
]

const customFetchMetadata = async (): Promise<IMetadata> => {

    // First, get the default metadata from LayerZero
    const defaultMetadata = await defaultFetchMetadata()

    // Collect all unique endpoint IDs from configured contracts
    const configuredContracts = [fujiContract, sepoliaContract, amoyContract, baseContract, arbitrumContract, optimismContract, solanaContract] // <-- ADD YOUR CONTRACTS HERE TOO
    const configuredEids = [...new Set(configuredContracts.map((contract) => contract.eid))]

    // Discover chainKeys for configured endpoints
    const chainKeyMap: Record<number, string> = {}

    for (const [chainKey, chainData] of Object.entries(defaultMetadata)) {
        if (chainData.deployments) {
            for (const deployment of chainData.deployments) {
                const eid = Number(deployment.eid)
                if (configuredEids.includes(eid)) {
                    chainKeyMap[eid] = chainKey
                }
            }
        }
    }

    // Log discovered chainKeys
    if (Object.keys(chainKeyMap).length > 0) {
        logger.info('Discovered chainKey mappings:')
        configuredContracts.forEach((contract) => {
            const chainKey = chainKeyMap[contract.eid]
            if (chainKey) {
                logger.info(`  ${contract.contractName} (eid: ${contract.eid}): ${chainKey}`)
            }
        })
    } else {
        logger.warn('No chainKeys found for configured endpoints')
    }


    // ============================================================================
    // CUSTOM EXECUTOR AND DVN ADDRESSES
    // ============================================================================

    const customDVNsByEid: Record<number, { address: string }> = {
        [EndpointId.ARBSEP_V2_TESTNET]: { address: '0xc488a71654d02bccd2df354c64ccad0486123952' },
        [EndpointId.BASESEP_V2_TESTNET]: { address: '0x32071370a188c4feada806db040bbcf65f9ff408' },
        [EndpointId.AVALANCHE_V2_TESTNET]: { address: '0x437ca2d1b77f6e930e0670a8d9933d6f5e02cb1d' }, 
        [EndpointId.OPTSEP_V2_TESTNET]: { address: '0x6097bc7aa78626dedcf1a4c44f647e90179c4fdc' },
        [EndpointId.SEPOLIA_V2_TESTNET]: { address: '0x87cbbc820fd1113b4bb4432576f8b165469ef730' }, 
        [EndpointId.AMOY_V2_TESTNET]: { address:'0x04094e780b086e40950e86a1df399ec8ee9f305c' },
        [EndpointId.SOLANA_V2_TESTNET]: { address: '5WYAUe5czU9DUL4CDQin9Wu1ACgsDyZZvuci96tLCAZ4' }, 

    }

    // Build the extended metadata dynamically based on discovered chainKeys
    const extendedMetadata: IMetadata = { ...defaultMetadata }

    // Add custom executors and DVNs for each configured endpoint
    configuredEids.forEach((eid) => {
        const chainKey = chainKeyMap[eid]
        if (!chainKey) {
            logger.warn(`No chainKey found for eid ${eid}, skipping custom executor/DVN configuration`)
            return
        }

        // Initialize chain metadata if it doesn't exist
        if (!extendedMetadata[chainKey]) {
            extendedMetadata[chainKey] = defaultMetadata[chainKey] || {}
        }

        // Add custom DVN if defined for this endpoint
        const customDVN = customDVNsByEid[eid]
        if (customDVN) {
            extendedMetadata[chainKey] = {
                ...extendedMetadata[chainKey],
                dvns: {
                    ...extendedMetadata[chainKey]?.dvns,
                    [customDVN.address]: {
                        version: 2,
                        canonicalName: 'FCATDvn',
                        id: `fcat-dvn-${chainKey}`,
                    },
                },
            }
        }
    })

    return extendedMetadata
}



const pathways: TwoWayConfig[] = [
    [
        fujiContract, // EVM contract
        solanaContract, // Solana contract
        [['LayerZero Labs'], [['FCATDvn'],1]], // [ requiredDVN[], [ optionalDVN[]$
        [1, 1], // [EVM to Solana confirmations, Solana to EVM confirmations]
        [SOLANA_ENFORCED_OPTIONS, EVM_ENFORCED_OPTIONS], // Solana enforcedOptions, EVM enforcedOptions
    ],
    [
        sepoliaContract, // EVM contract
        solanaContract, // Solana contract
        [['LayerZero Labs'], [['FCATDvn'],1]], // [ requiredDVN[], [ optionalDVN[]$
        [1, 1], // [EVM to Solana confirmations, Solana to EVM confirmations]
        [SOLANA_ENFORCED_OPTIONS, EVM_ENFORCED_OPTIONS], // Solana enforcedOptions, EVM enforcedOptions
    ],
    [
        arbitrumContract, // EVM contract
        solanaContract, // Solana contract
        [['LayerZero Labs'], [['FCATDvn'],1]], // [ requiredDVN[], [ optionalDVN[]$
        [1, 1], // [EVM to Solana confirmations, Solana to EVM confirmations]
        [SOLANA_ENFORCED_OPTIONS, EVM_ENFORCED_OPTIONS], // Solana enforcedOptions, EVM enforcedOptions
    ],
    [
        optimismContract, // EVM contract
        solanaContract, // Solana contract
        [['LayerZero Labs'], [['FCATDvn'],1]], // [ requiredDVN[], [ optionalDVN[]$
        [1, 1], // [EVM to Solana confirmations, Solana to EVM confirmations]
        [SOLANA_ENFORCED_OPTIONS, EVM_ENFORCED_OPTIONS], // Solana enforcedOptions, EVM enforcedOptions
    ],
    [
        amoyContract, // EVM contract
        solanaContract, // Solana contract
        [['LayerZero Labs'], [['FCATDvn'],1]], // [ requiredDVN[], [ optionalDVN[]$
        [1, 1], // [EVM to Solana confirmations, Solana to EVM confirmations]
        [SOLANA_ENFORCED_OPTIONS, EVM_ENFORCED_OPTIONS], // Solana enforcedOptions, EVM enforcedOptions
    ],
    [
        baseContract, // EVM contract
        solanaContract, // Solana contract
        [['LayerZero Labs'], [['FCATDvn'],1]], // [ requiredDVN[], [ optionalDVN[]$
        [1, 1], // [EVM to Solana confirmations, Solana to EVM confirmations]
        [SOLANA_ENFORCED_OPTIONS, EVM_ENFORCED_OPTIONS], // Solana enforcedOptions, EVM enforcedOptions
    ],
    // Sepolia
    [
        sepoliaContract, // Chain A contract
        fujiContract, // Chain B contract
        [['LayerZero Labs'], [['FCATDvn'],1]], // [ requiredDVN[], [ optionalDVN[]$
        [1, 1], // [A to B confirmations, B to A confirmations]
        [EVM_ENFORCED_OPTIONS, EVM_ENFORCED_OPTIONS], // Chain B enforcedOptio
        // ns, Chain A enforcedOptions
    ], 
    [
        sepoliaContract, // Chain A contract
        amoyContract, // Chain B contract
        [['LayerZero Labs'], [['FCATDvn'],1]], // [ requiredDVN[], [ optionalDVN[]$
        [1, 1], // [A to B confirmations, B to A confirmations]
        [EVM_ENFORCED_OPTIONS, EVM_ENFORCED_OPTIONS], // Chain B enforcedOptio
        // ns, Chain A enforcedOptions
    ], 
    [
        sepoliaContract, // Chain A contract
        optimismContract, // Chain B contract
        [['LayerZero Labs'], [['FCATDvn'],1]], // [ requiredDVN[], [ optionalDVN[]$
        [1, 1], // [A to B confirmations, B to A confirmations]
        [EVM_ENFORCED_OPTIONS, EVM_ENFORCED_OPTIONS], // Chain B enforcedOptio
        // ns, Chain A enforcedOptions
    ], 
    [
       sepoliaContract, // Chain A contract
       arbitrumContract, // Chain B contract
        [['LayerZero Labs'], [['FCATDvn'],1]], // [ requiredDVN[], [ optionalDVN[]$
        [1, 1], // [A to B confirmations, B to A confirmations]
        [EVM_ENFORCED_OPTIONS, EVM_ENFORCED_OPTIONS], // Chain B enforcedOptio
        // ns, Chain A enforcedOptions
    ], 
    [
        sepoliaContract, // Chain A contract
        baseContract, // Chain B contract
        [['LayerZero Labs'], [['FCATDvn'],1]], // [ requiredDVN[], [ optionalDVN[]$
        [1, 1], // [A to B confirmations, B to A confirmations]
        [EVM_ENFORCED_OPTIONS, EVM_ENFORCED_OPTIONS], // Chain B enforcedOptio
        // ns, Chain A enforcedOptions
    ], 

// fuji
    [
        amoyContract, // Chain A contract
        fujiContract, // Chain B contract
        [['LayerZero Labs'], [['FCATDvn'],1]], // [ requiredDVN[], [ optionalDVN[]$
        [1, 1], // [A to B confirmations, B to A confirmations]
        [EVM_ENFORCED_OPTIONS, EVM_ENFORCED_OPTIONS], // Chain B enforcedOptio
        // ns, Chain A enforcedOptions
    ], 
    [
        baseContract, // Chain A contract
        fujiContract, // Chain B contract
        [['LayerZero Labs'], [['FCATDvn'],1]], // [ requiredDVN[], [ optionalDVN[]$
        [1, 1], // [A to B confirmations, B to A confirmations]
        [EVM_ENFORCED_OPTIONS, EVM_ENFORCED_OPTIONS], // Chain B enforcedOptio
        // ns, Chain A enforcedOptions
    ], 
    [
        arbitrumContract, // Chain A contract
        fujiContract, // Chain B contract
        [['LayerZero Labs'], [['FCATDvn'],1]], // [ requiredDVN[], [ optionalDVN[]$
        [1, 1], // [A to B confirmations, B to A confirmations]
        [EVM_ENFORCED_OPTIONS, EVM_ENFORCED_OPTIONS], // Chain B enforcedOptio
        // ns, Chain A enforcedOptions
    ], 
    [
        optimismContract, // Chain A contract
        fujiContract, // Chain B contract
        [['LayerZero Labs'], [['FCATDvn'],1]], // [ requiredDVN[], [ optionalDVN[]$
        [1, 1], // [A to B confirmations, B to A confirmations]
        [EVM_ENFORCED_OPTIONS, EVM_ENFORCED_OPTIONS], // Chain B enforcedOptio
        // ns, Chain A enforcedOptions
    ], 

// amoy
    [
        amoyContract, // Chain A contract
        baseContract, // Chain B contract
        [['LayerZero Labs'], [['FCATDvn'],1]], // [ requiredDVN[], [ optionalDVN[]$
        [1, 1], // [A to B confirmations, B to A confirmations]
        [EVM_ENFORCED_OPTIONS, EVM_ENFORCED_OPTIONS], // Chain B enforcedOptio
        // ns, Chain A enforcedOptions
    ], 
    [
        amoyContract, // Chain A contract
        optimismContract, // Chain B contract
        [['LayerZero Labs'], [['FCATDvn'],1]], // [ requiredDVN[], [ optionalDVN[]$
        [1, 1], // [A to B confirmations, B to A confirmations]
        [EVM_ENFORCED_OPTIONS, EVM_ENFORCED_OPTIONS], // Chain B enforcedOptio
        // ns, Chain A enforcedOptions
    ], 
    [
        amoyContract, // Chain A contract
        arbitrumContract, // Chain B contract
        [['LayerZero Labs'], [['FCATDvn'],1]], // [ requiredDVN[], [ optionalDVN[]$
        [1, 1], // [A to B confirmations, B to A confirmations]
        [EVM_ENFORCED_OPTIONS, EVM_ENFORCED_OPTIONS], // Chain B enforcedOptio
        // ns, Chain A enforcedOptions
    ], 

// arbitrum
    [
        arbitrumContract, // Chain A contract
        baseContract, // Chain B contract
        [['LayerZero Labs'], [['FCATDvn'],1]], // [ requiredDVN[], [ optionalDVN[]$
        [1, 1], // [A to B confirmations, B to A confirmations]
        [EVM_ENFORCED_OPTIONS, EVM_ENFORCED_OPTIONS], // Chain B enforcedOptio
        // ns, Chain A enforcedOptions
    ], 
    [
        arbitrumContract, // Chain A contract
        optimismContract, // Chain B contract
        [['LayerZero Labs'], [['FCATDvn'],1]], // [ requiredDVN[], [ optionalDVN[]$
        [1, 1], // [A to B confirmations, B to A confirmations]
        [EVM_ENFORCED_OPTIONS, EVM_ENFORCED_OPTIONS], // Chain B enforcedOptio
        // ns, Chain A enforcedOptions
    ], 

// base
    [
        optimismContract, // Chain A contract
        baseContract, // Chain B contract
        [['LayerZero Labs'], [['FCATDvn'],1]], // [ requiredDVN[], [ optionalDVN[]$
        [1, 1], // [A to B confirmations, B to A confirmations]
        [EVM_ENFORCED_OPTIONS, EVM_ENFORCED_OPTIONS], // Chain B enforcedOptio
        // ns, Chain A enforcedOptions
    ],     
   
  ]
export default async function () {
    const connections = await generateConnectionsConfig(pathways, { fetchMetadata: customFetchMetadata });
    return {
    	contracts: [
    		{ contract: fujiContract },
    		{ contract: sepoliaContract },
   		    { contract: amoyContract },
            { contract: arbitrumContract },
            { contract: baseContract },
            { contract: optimismContract },
		    { contract: solanaContract }
 	    ],
        connections,
    }
}

