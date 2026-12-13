
// 01. IMPORTS — 导入工具

import express from 'express';
import { createServer } from 'node:http';
import { Server } from 'socket.io';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs';


// 02. SERVER — 创建服务器

const app = express();
const server = createServer(app);
const io = new Server(server);

app.use(express.static(
  fileURLToPath(new URL('./dist', import.meta.url))
));


// 03. PLAYERS — 在线玩家

const players = new Map();


// 04. STORAGE — 孢子存储系统

const dataDir =
  process.env.RAILWAY_VOLUME_MOUNT_PATH ||
  fileURLToPath(new URL('./data', import.meta.url));

fs.mkdirSync(dataDir, { recursive: true });

const sporesFile = path.join(dataDir, 'spores.json');

const seedFile = fileURLToPath(
  new URL('./spores-seed.json', import.meta.url)
);

const MAX_SPORES = 250;

let spores = [];


// Validate coordinates — 检查坐标

function validPosition(data) {

  return data &&
    [data.x, data.y, data.z].every(
      n => Number.isFinite(n) &&
      Math.abs(n) < 10000
    );

}


// Load saved spores — 读取历史孢子

const sourceFile = fs.existsSync(sporesFile)
  ? sporesFile
  : seedFile;

if (fs.existsSync(sourceFile)) {

  const saved = JSON.parse(
    fs.readFileSync(sourceFile, 'utf8')
  );

  if (Array.isArray(saved)) {

    spores = saved
      .filter(s =>
        validPosition(s) &&
        typeof s.id === 'string'
      )
      .slice(0, MAX_SPORES);

  }

}


// Save spores — 保存孢子

function saveSpores() {

  const tempFile = sporesFile + '.tmp';

  fs.writeFileSync(
    tempFile,
    JSON.stringify(spores, null, 2)
  );

  fs.renameSync(tempFile, sporesFile);

}


// 05. CONNECTION — 玩家连接

io.on('connection', socket => {

  console.log('Firefly connected:', socket.id);

  socket.emit(
    'players:init',
    Object.fromEntries(players)
  );

  socket.emit('spores:init', spores);

  let lastUpdate = 0;
  let lastSpore = 0;


  // 06. MOVEMENT & LIGHT
  // 同步位置与灯光状态

  socket.on('player:move', data => {

    if (!validPosition(data)) return;

    const now = Date.now();

    if (now - lastUpdate < 50) return;

    lastUpdate = now;

    const player = {

      x: data.x,
      y: data.y,
      z: data.z,

      lightOn: data.lightOn !== false

    };

    players.set(socket.id, player);

    socket.broadcast.emit('player:update', {

      id: socket.id,
      ...player

    });

  });


  // 07. SHARED SPORES
  // 创建并分享孢子

  socket.on('spore:create', data => {

    if (!validPosition(data)) return;

    if (spores.length >= MAX_SPORES) return;

    const player = players.get(socket.id);

    if (!player) return;

    const now = Date.now();

    if (now - lastSpore < 500) return;

    const distance = Math.hypot(
      data.x - player.x,
      data.y - player.y,
      data.z - player.z
    );

    if (distance > 45) return;

    lastSpore = now;

    const spore = {

      id: randomUUID(),

      x: data.x,
      y: data.y,
      z: data.z

    };

    spores.push(spore);

    try {

      saveSpores();

    } catch (error) {

      spores.pop();

      console.error('Spore save failed:', error);

      return;

    }

    io.emit('spore:created', spore);

  });


  // 08. DISCONNECT
  // 玩家离开

  socket.on('disconnect', () => {

    players.delete(socket.id);

    io.emit('player:left', socket.id);

    console.log(
      'Firefly disconnected:', socket.id
    );

  });

});


// 09. START SERVER — 启动服务器

const PORT = process.env.PORT || 3001;

server.listen(PORT, '0.0.0.0', () => {

  console.log(
    'Multiplayer server running on port ' + PORT
  );

  console.log('Saved spores:', spores.length);

});
