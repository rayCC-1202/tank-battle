# 坦克大战 Tank Battle

一个基于 HTML5 Canvas 的经典坦克大战游戏，使用纯 JavaScript 实现，无任何依赖。

A classic Tank Battle game built with HTML5 Canvas and vanilla JavaScript. No dependencies.

## 在线体验 Live Demo

打开 `index.html` 即可直接游玩，或部署到 GitHub Pages。

Just open `index.html` in your browser, or deploy to GitHub Pages.

## 玩法 How to Play

| 按键 Key | 操作 Action |
|---------|------------|
| `W` / `↑` | 向上移动 Move Up |
| `S` / `↓` | 向下移动 Move Down |
| `A` / `←` | 向左移动 Move Left |
| `D` / `→` | 向右移动 Move Right |
| `Space` | 射击 Shoot |
| `P` | 暂停 Pause |

## 特性 Features

- 多种敌方坦克类型（普通、快速、强力、装甲）
- 可破坏的砖墙和不可破坏的钢墙
- 水域、草丛等地形元素
- 道具系统（升级、生命、护盾、炸弹）
- 关卡递进，难度逐步提升
- 复古像素风音效（Web Audio API）
- 鹰巢防守模式

- Multiple enemy tank types (basic, fast, power, armor)
- Destructible bricks and indestructible steel walls
- Water, bushes, and ice terrain
- Power-ups (star, life, shield, bomb)
- Progressive level difficulty
- Retro 8-bit sound effects via Web Audio API
- Eagle base defense mode

## 文件结构 Project Structure

```
.
├── index.html    # 入口 entry point
├── style.css     # 样式 styles
├── game.js       # 游戏主逻辑 main game logic
└── README.md
```

## 开发 Development

无需任何构建工具。直接编辑文件并刷新浏览器即可。

No build tools required. Edit and refresh.

```bash
# 可选: 使用任意静态服务器
# Optional: serve with any static server
python -m http.server 8000
# 然后访问 http://localhost:8000
```

## 部署到 GitHub Pages

1. Push 到 `main` 分支
2. 仓库设置 → Pages → Source 选择 `main` 分支根目录
3. 访问 `https://<username>.github.io/<repo-name>/`

## License

MIT
