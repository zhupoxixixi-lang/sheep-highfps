# 像素小丑牌 (Pixel Joker)

像素风单机小丑牌（Balatro-like）HTML5 小游戏，纯 Canvas + 原生 JS 实现，零依赖，支持本地直接双击运行与多档变速。

## 运行方式

- **直接运行**：双击打开 [index.html](index.html) 即可在浏览器中游玩（兼容 `file://` 协议）。
- **本地服务**：也可在 `pixel-joker` 目录运行 `python -m http.server 8765`，访问 `http://localhost:8765`。

## 玩法简介

1. 选择盲注（小盲注 / 大盲注 / Boss 盲注）开始挑战，在有限出牌次数内达到目标分数。
2. 最多选中 5 张手牌打出，按牌型获得「基础筹码 × 基础倍率」，再依次结算计分牌与小丑牌加成。
3. 过关后领取奖金与利息，进入商店购买小丑牌或星球牌（升级对应牌型），可随时调整小丑顺序或卖出。
4. 击败 Ante 8 Boss 即通关，可选择继续挑战「无尽模式」。

## 操作说明

- **鼠标左键**：选牌 / 点击按钮 / 选中已有小丑进行左右换位或卖出
- **鼠标右键**：取消当前全部选牌
- **数字键 `1`–`8`**：切换对应位置手牌的选中状态
- **`Enter`**：出牌（标题界面开始游戏）
- **`D`**：弃牌
- **`F`**：切换游戏速度（`x1` / `x2` / `x4` / `x8`，自动记忆）
- **`Space`**：计分动画期间直接跳过并结算
- **`M`**：静音 / 开启音效
- **`Esc`**：打开 / 关闭游戏菜单（继续游戏、重新开始、返回标题、以及动效强度 / CRT 扫描线 / 四色高对比花色设置）
- **点击右下角牌库**：打开 / 关闭剩余牌库花色点数一览

## 单元测试

```bash
node tests/test.js
node tests/visual_integrity.test.js
```

## 特效素材与许可

`assets/fx/` 下的像素特效精灵表来自 [pixelfx](https://pixelfx.io/effects/)（[patch-gg/pixelfx](https://github.com/patch-gg/pixelfx)），采用 MIT 许可，版权声明见 [LICENSES/pixelfx-LICENSE.txt](LICENSES/pixelfx-LICENSE.txt)。

| 特效 | 触发时机 |
|---|---|
| hit-spark | 计分牌加筹码 |
| collect-burst | 小丑 +倍率 / +筹码、买入小丑 |
| crit-hit | 小丑 ×倍率 |
| flame-pillar | 本手牌足以过关（"着火"） |
| firework-burst | 过关 |
| coin-spin | 领取结算奖金、卖出小丑 |
| power-star | 购买星球牌升级 |
| poof | 弃牌、卖出小丑 |
| hex-sigil | 进入 Boss 盲注 |

`js/fx_data.js` 由各特效的 `sheet.json` 生成（不使用 fetch，保证 `file://` 下可运行）。特效按游戏时间播放，会跟随 x1/x2/x4/x8 加速。
