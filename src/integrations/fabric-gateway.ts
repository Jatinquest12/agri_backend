import fs from "fs";
import path from "path";
import { createPrivateKey } from "crypto";
import * as grpc from "@grpc/grpc-js";
import {
  connect,
  Contract,
  Gateway,
  Identity,
  Signer,
  hash,
  signers,
} from "@hyperledger/fabric-gateway";

export type FabricContractKind =
  | "farmRegistry"
  | "dataAnchor"
  | "proofStore"
  | "credit"
  | "insurance"
  | "marketplace";

type FabricConfig = {
  endpoint: string;
  tlsCertPath: string;
  mspId: string;
  certPath: string;
  keyPath: string;
  serverHostOverride?: string;
  /** When true, use FABRIC_CHAINCODE for all kinds (cmd/agrimvp combined package). */
  aggregated: boolean;
  defaultChannel: string;
  channelByKind: Partial<Record<FabricContractKind, string>>;
  chaincodeByKind: Record<FabricContractKind, string>;
  singleChaincode?: string;
};

type FabricSession = {
  gateway: Gateway;
  grpcClient: grpc.Client;
  config: FabricConfig;
  contractCache: Map<string, Contract>;
};

const CONTRACT_CLASS: Record<FabricContractKind, string> = {
  farmRegistry: "FarmRegistryContract",
  dataAnchor: "DataAnchorContract",
  proofStore: "ProofStoreContract",
  credit: "CreditContract",
  insurance: "InsuranceContract",
  marketplace: "MarketplaceContract",
};

let sessionPromise: Promise<FabricSession> | undefined;

const getEnv = (key: string): string => {
  const value = process.env[key];
  if (!value) {
    throw new Error(`Missing Fabric config: ${key}`);
  }
  return value;
};

const getEnvOptional = (key: string): string | undefined => {
  const value = process.env[key];
  return value && value.length > 0 ? value : undefined;
};

const loadFabricConfig = (): FabricConfig => {
  const aggregated =
    String(process.env.FABRIC_AGGREGATED).toLowerCase() === "true";

  const defaultChannel = getEnvOptional("FABRIC_CHANNEL") ?? "agritrust-channel";
  const singleChaincode = getEnvOptional("FABRIC_CHAINCODE");

  const chaincodeByKind: Record<FabricContractKind, string> = aggregated
    ? {
        farmRegistry: singleChaincode ?? getEnv("FABRIC_CHAINCODE"),
        dataAnchor: singleChaincode ?? getEnv("FABRIC_CHAINCODE"),
        proofStore: singleChaincode ?? getEnv("FABRIC_CHAINCODE"),
        credit: singleChaincode ?? getEnv("FABRIC_CHAINCODE"),
        insurance: singleChaincode ?? getEnv("FABRIC_CHAINCODE"),
        marketplace: singleChaincode ?? getEnv("FABRIC_CHAINCODE"),
      }
    : {
        farmRegistry:
          getEnvOptional("FABRIC_CHAINCODE_FARM") ?? "farmregistrycc",
        dataAnchor:
          getEnvOptional("FABRIC_CHAINCODE_DATA") ?? "dataanchorcc",
        proofStore:
          getEnvOptional("FABRIC_CHAINCODE_PROOF") ?? "proofstorecc",
        credit:
          getEnvOptional("FABRIC_CHAINCODE_CREDIT") ?? "creditcc",
        insurance:
          getEnvOptional("FABRIC_CHAINCODE_INSURANCE") ?? "insurancecc",
        marketplace:
          getEnvOptional("FABRIC_CHAINCODE_MARKET") ?? "marketplacecc",
      };

  return {
    endpoint: getEnv("FABRIC_GATEWAY_ENDPOINT"),
    tlsCertPath: getEnv("FABRIC_TLS_CERT_PATH"),
    mspId: getEnv("FABRIC_MSP_ID"),
    certPath: getEnv("FABRIC_IDENTITY_CERT_PATH"),
    keyPath: getEnv("FABRIC_IDENTITY_KEY_PATH"),
    serverHostOverride: getEnvOptional("FABRIC_SERVER_HOST_OVERRIDE"),
    aggregated,
    defaultChannel,
    channelByKind: {
      farmRegistry: getEnvOptional("FABRIC_CHANNEL_FARM"),
      dataAnchor: getEnvOptional("FABRIC_CHANNEL_DATA"),
      proofStore: getEnvOptional("FABRIC_CHANNEL_PROOF"),
      credit: getEnvOptional("FABRIC_CHANNEL_CREDIT"),
      insurance: getEnvOptional("FABRIC_CHANNEL_INSURANCE"),
      marketplace: getEnvOptional("FABRIC_CHANNEL_MARKET"),
    },
    chaincodeByKind,
    singleChaincode: aggregated ? (singleChaincode ?? getEnv("FABRIC_CHAINCODE")) : undefined,
  };
};

const channelFor = (config: FabricConfig, kind: FabricContractKind): string =>
  config.channelByKind[kind] ?? config.defaultChannel;

const newGrpcConnection = (config: FabricConfig): grpc.Client => {
  const tlsRootCert = fs.readFileSync(path.resolve(config.tlsCertPath));
  const credentials = grpc.credentials.createSsl(tlsRootCert);
  return new grpc.Client(config.endpoint, credentials, {
    "grpc.ssl_target_name_override": config.serverHostOverride,
  });
};

const newIdentity = (config: FabricConfig): Identity => ({
  mspId: config.mspId,
  credentials: fs.readFileSync(path.resolve(config.certPath)),
});

const newSigner = (config: FabricConfig): Signer => {
  const privateKeyPem = fs.readFileSync(path.resolve(config.keyPath));
  const privateKey = createPrivateKey(privateKeyPem);
  return signers.newPrivateKeySigner(privateKey);
};

const contractCacheKey = (
  config: FabricConfig,
  kind: FabricContractKind,
): string =>
  `${channelFor(config, kind)}|${config.chaincodeByKind[kind]}|${CONTRACT_CLASS[kind]}`;

const getContract = (
  session: FabricSession,
  kind: FabricContractKind,
): Contract => {
  const cacheKey = contractCacheKey(session.config, kind);
  const hit = session.contractCache.get(cacheKey);
  if (hit) {
    return hit;
  }
  const network = session.gateway.getNetwork(
    channelFor(session.config, kind),
  );
  const contract = network.getContract(
    session.config.chaincodeByKind[kind],
    CONTRACT_CLASS[kind],
  );
  session.contractCache.set(cacheKey, contract);
  return contract;
};

const openFabricSession = async (): Promise<FabricSession> => {
  const config = loadFabricConfig();
  const grpcClient = newGrpcConnection(config);
  const identity = newIdentity(config);
  const signer = newSigner(config);

  const gateway = connect({
    client: grpcClient,
    identity,
    signer,
    hash: hash.sha256,
  });

  return {
    gateway,
    grpcClient,
    config,
    contractCache: new Map(),
  };
};

const getSession = async (): Promise<FabricSession> => {
  if (!sessionPromise) {
    sessionPromise = openFabricSession();
  }
  return sessionPromise;
};

export const fabricGatewayEnabled = (): boolean =>
  String(process.env.FABRIC_ENABLED).toLowerCase() === "true";

export const submitFabricTransaction = async (
  kind: FabricContractKind,
  fn: string,
  ...args: string[]
): Promise<string> => {
  const session = await getSession();
  const contract = getContract(session, kind);
  const resultBytes = await contract.submitTransaction(fn, ...args);
  const result = Buffer.from(resultBytes).toString("utf8");
  return result || "submitted";
};

export const evaluateFabricTransaction = async (
  kind: FabricContractKind,
  fn: string,
  ...args: string[]
): Promise<string> => {
  const session = await getSession();
  const contract = getContract(session, kind);
  const resultBytes = await contract.evaluateTransaction(fn, ...args);
  return Buffer.from(resultBytes).toString("utf8");
};
