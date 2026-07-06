"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.evaluateFabricTransaction = exports.submitFabricTransaction = exports.fabricGatewayEnabled = void 0;
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const crypto_1 = require("crypto");
const grpc = __importStar(require("@grpc/grpc-js"));
const fabric_gateway_1 = require("@hyperledger/fabric-gateway");
const CONTRACT_CLASS = {
    farmRegistry: "FarmRegistryContract",
    dataAnchor: "DataAnchorContract",
    proofStore: "ProofStoreContract",
};
let sessionPromise;
const getEnv = (key) => {
    const value = process.env[key];
    if (!value) {
        throw new Error(`Missing Fabric config: ${key}`);
    }
    return value;
};
const getEnvOptional = (key) => {
    const value = process.env[key];
    return value && value.length > 0 ? value : undefined;
};
const loadFabricConfig = () => {
    const aggregated = String(process.env.FABRIC_AGGREGATED).toLowerCase() === "true";
    const defaultChannel = getEnvOptional("FABRIC_CHANNEL") ?? "agritrust-channel";
    const singleChaincode = getEnvOptional("FABRIC_CHAINCODE");
    const chaincodeByKind = aggregated
        ? {
            farmRegistry: singleChaincode ?? getEnv("FABRIC_CHAINCODE"),
            dataAnchor: singleChaincode ?? getEnv("FABRIC_CHAINCODE"),
            proofStore: singleChaincode ?? getEnv("FABRIC_CHAINCODE"),
        }
        : {
            farmRegistry: getEnvOptional("FABRIC_CHAINCODE_FARM") ?? "farmregistrycc",
            dataAnchor: getEnvOptional("FABRIC_CHAINCODE_DATA") ?? "dataanchorcc",
            proofStore: getEnvOptional("FABRIC_CHAINCODE_PROOF") ?? "proofstorecc",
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
        },
        chaincodeByKind,
        singleChaincode: aggregated ? (singleChaincode ?? getEnv("FABRIC_CHAINCODE")) : undefined,
    };
};
const channelFor = (config, kind) => config.channelByKind[kind] ?? config.defaultChannel;
const newGrpcConnection = (config) => {
    const tlsRootCert = fs_1.default.readFileSync(path_1.default.resolve(config.tlsCertPath));
    const credentials = grpc.credentials.createSsl(tlsRootCert);
    return new grpc.Client(config.endpoint, credentials, {
        "grpc.ssl_target_name_override": config.serverHostOverride,
    });
};
const newIdentity = (config) => ({
    mspId: config.mspId,
    credentials: fs_1.default.readFileSync(path_1.default.resolve(config.certPath)),
});
const newSigner = (config) => {
    const privateKeyPem = fs_1.default.readFileSync(path_1.default.resolve(config.keyPath));
    const privateKey = (0, crypto_1.createPrivateKey)(privateKeyPem);
    return fabric_gateway_1.signers.newPrivateKeySigner(privateKey);
};
const contractCacheKey = (config, kind) => `${channelFor(config, kind)}|${config.chaincodeByKind[kind]}|${CONTRACT_CLASS[kind]}`;
const getContract = (session, kind) => {
    const cacheKey = contractCacheKey(session.config, kind);
    const hit = session.contractCache.get(cacheKey);
    if (hit) {
        return hit;
    }
    const network = session.gateway.getNetwork(channelFor(session.config, kind));
    const contract = network.getContract(session.config.chaincodeByKind[kind], CONTRACT_CLASS[kind]);
    session.contractCache.set(cacheKey, contract);
    return contract;
};
const openFabricSession = async () => {
    const config = loadFabricConfig();
    const grpcClient = newGrpcConnection(config);
    const identity = newIdentity(config);
    const signer = newSigner(config);
    const gateway = (0, fabric_gateway_1.connect)({
        client: grpcClient,
        identity,
        signer,
        hash: fabric_gateway_1.hash.sha256,
    });
    return {
        gateway,
        grpcClient,
        config,
        contractCache: new Map(),
    };
};
const getSession = async () => {
    if (!sessionPromise) {
        sessionPromise = openFabricSession();
    }
    return sessionPromise;
};
const fabricGatewayEnabled = () => String(process.env.FABRIC_ENABLED).toLowerCase() === "true";
exports.fabricGatewayEnabled = fabricGatewayEnabled;
const submitFabricTransaction = async (kind, fn, ...args) => {
    const session = await getSession();
    const contract = getContract(session, kind);
    const resultBytes = await contract.submitTransaction(fn, ...args);
    const result = Buffer.from(resultBytes).toString("utf8");
    return result || "submitted";
};
exports.submitFabricTransaction = submitFabricTransaction;
const evaluateFabricTransaction = async (kind, fn, ...args) => {
    const session = await getSession();
    const contract = getContract(session, kind);
    const resultBytes = await contract.evaluateTransaction(fn, ...args);
    return Buffer.from(resultBytes).toString("utf8");
};
exports.evaluateFabricTransaction = evaluateFabricTransaction;
