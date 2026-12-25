# 熱気球

高さを変えて風を選び、的へ着陸する3Dゲーム。操作はバーナー1つだけ。

遊ぶ: https://techgymjp.github.io/kikyu/ （`?lang=en` のように言語を指定できます）

いまは**段階1（試作）**です。朝の田んぼ、風の層2つ、ほかの気球5機、着陸の距離まで。

- 遊び心地の数値は `js/config.js` に集約（風の強さと向き、層の高さ、遅れ、上下の速さ）
- 気球の動きは `js/sim.js`。乱数なし。同じ操作なら同じ場所に降ります
- 見た目 `js/scene.js`、音 `js/audio.js`、20言語の文言 `js/i18n.js`

```bash
npm start   # http://localhost:8080
npm test
```

`vendor/three.slim.js` は three.js 0.180.0 から使う部品だけを esbuild でまとめたものです（MIT）。
部品を増やすときは、`js/scene.js` で使う名前を `export { … } from 'three'` と並べたファイルを esbuild で束ね直します。
