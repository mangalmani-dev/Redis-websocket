import express from "express";
import axios from "axios";
import Redis from "ioredis";
import http from "http";
import { Server } from "socket.io";

const app = express();
const PORT = 8000;

// STATE
const state = new Array(100).fill(false);

//  SERVER SETUP 
const httpServer = http.createServer(app);

const io = new Server(httpServer, {
  cors: {
    origin: "*",
  },
});

app.use(express.static("./public"));
app.use(express.json());

// REDIS 
const redis = new Redis({
  host: "localhost",
  port: 6379,
});

//  SOCKET.IO 
io.on("connection", (socket) => {
  console.log("Socket connected:", socket.id);

  socket.on("checkbox-update", ({ index, value }) => {
    state[index] = value; 

    io.emit("checkbox-update", { index, value });
  });

  socket.on("disconnect", () => {
    console.log("Socket disconnected:", socket.id);
  });
});

//  ROUTES 
app.get("/state", (req, res) => {
  res.json({ state });
});

app.get("/", (req, res) => {
  res.status(200).json({ status: "success" });
});

//  RATE LIMITER (FIXED POSITION)
app.use(async (req, res, next) => {
  const key = "rate-limiter";
  const value = await redis.get(key);

  if (value === null) {
    await redis.set(key, 1);
    await redis.expire(key, 60);
    return next();
  }

  if (Number(value) > 10) {
    return res.status(429).json({ message: "Too many requests" });
  }

  await redis.incr(key);
  next();
});

// BOOKS API
app.get("/books", async (req, res) => {
  const response = await axios.get(
    "https://api.freeapi.app/api/v1/public/books"
  );

  res.json(response.data);
});

app.get("/books/total", async (req, res) => {
  const cachedValue = await redis.get("totalPageValue");

  if (cachedValue) {
    console.log("Cache hit");
    return res.json({ totalPageCount: Number(cachedValue) });
  }

  console.log("Cache miss");
  const response = await axios.get(
    "https://api.freeapi.app/api/v1/public/books"
  );

  const totalPageCount = response?.data?.data?.data.reduce(
    (acc: number, curr: { volumeInfo?: { pageCount?: number } }) => {
      return acc + (curr.volumeInfo?.pageCount ?? 0);
    },
    0
  );

  await redis.set("totalPageValue", totalPageCount);

  res.json({ totalPageCount });
});

// START SERVER 
httpServer.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});
