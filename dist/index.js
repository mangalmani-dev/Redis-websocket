"use strict";
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const axios_1 = __importDefault(require("axios"));
const ioredis_1 = __importDefault(require("ioredis"));
const http_1 = __importDefault(require("http"));
const socket_io_1 = require("socket.io");
const app = (0, express_1.default)();
const PORT = 8000;
// -------------------- STATE --------------------
const state = new Array(100).fill(false);
// -------------------- SERVER SETUP --------------------
const httpServer = http_1.default.createServer(app);
const io = new socket_io_1.Server(httpServer, {
    cors: {
        origin: "*",
    },
});
app.use(express_1.default.static("./public"));
app.use(express_1.default.json());
// -------------------- REDIS --------------------
const redis = new ioredis_1.default({
    host: "localhost",
    port: 6379,
});
// -------------------- SOCKET.IO --------------------
io.on("connection", (socket) => {
    console.log("Socket connected:", socket.id);
    socket.on("checkbox-update", ({ index, value }) => {
        state[index] = value; // ✅ FIXED (was wrong earlier)
        io.emit("checkbox-update", { index, value });
    });
    socket.on("disconnect", () => {
        console.log("Socket disconnected:", socket.id);
    });
});
// -------------------- ROUTES --------------------
app.get("/state", (req, res) => {
    res.json({ state });
});
app.get("/", (req, res) => {
    res.status(200).json({ status: "success" });
});
// -------------------- RATE LIMITER (FIXED POSITION) --------------------
app.use((req, res, next) => __awaiter(void 0, void 0, void 0, function* () {
    const key = "rate-limiter";
    const value = yield redis.get(key);
    if (value === null) {
        yield redis.set(key, 1);
        yield redis.expire(key, 60);
        return next();
    }
    if (Number(value) > 10) {
        return res.status(429).json({ message: "Too many requests" });
    }
    yield redis.incr(key);
    next();
}));
// -------------------- BOOKS API --------------------
app.get("/books", (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const response = yield axios_1.default.get("https://api.freeapi.app/api/v1/public/books");
    res.json(response.data);
}));
app.get("/books/total", (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a, _b;
    const cachedValue = yield redis.get("totalPageValue");
    if (cachedValue) {
        console.log("Cache hit");
        return res.json({ totalPageCount: Number(cachedValue) });
    }
    console.log("Cache miss");
    const response = yield axios_1.default.get("https://api.freeapi.app/api/v1/public/books");
    const totalPageCount = (_b = (_a = response === null || response === void 0 ? void 0 : response.data) === null || _a === void 0 ? void 0 : _a.data) === null || _b === void 0 ? void 0 : _b.data.reduce((acc, curr) => {
        var _a, _b;
        return acc + ((_b = (_a = curr.volumeInfo) === null || _a === void 0 ? void 0 : _a.pageCount) !== null && _b !== void 0 ? _b : 0);
    }, 0);
    yield redis.set("totalPageValue", totalPageCount);
    res.json({ totalPageCount });
}));
// -------------------- START SERVER --------------------
httpServer.listen(PORT, () => {
    console.log(`Server is running on port ${PORT}`);
});
