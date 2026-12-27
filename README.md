# 熱気球

高さを変えて風を選び、的へ着陸する3Dゲーム。操作はバーナー1つだけ。

遊ぶ: https://techgymjp.github.io/kikyu/ （`?lang=en` のように言語を指定できます）

10回の飛行と、日替わりの「今日の風」があります。

| 回 | 舞台 | 季節と天気 | 山場 |
|---|---|---|---|
| 1・2 | 朝の田んぼ | 春の桜／秋の紅葉 | 風の層は2つ |
| 3・4 | 広い川原 | 夏の入道雲／梅雨の雨 | 層は3つ。×印の手前の川に落ちると失敗 |
| 5・6 | 奇岩の谷 | 晴れた朝／雪 | 谷の中だけ風が逆になる |
| 7・8 | 砂漠の町 | 晴れ／雨のあとの花と流れる雲 | 層が5つと薄く、すぐ通り過ぎる |
| 9・10 | 夕暮れの草原 | 秋の落ち葉／冬の星と雪 | 途中で一度だけ風が変わる。ほかの気球が5秒先に曲がる |

花びら・落ち葉・雨・雪・雲も、その高さの風に流れます（`js/looks.js`）。

「今日の風」は日付だけから作ります（`js/daily.js`）。同じ日なら全員同じ風で、1日に1回だけ飛べます。途中で閉じても、開き直すと続きから飛びます。

速く降りすぎると、かごが跳ねて流されます。地面の手前で一度焚くと、そっと降りられます。

高さ10m以上なら、砂袋を1つ落とせます。着陸とは別に、×印の中心への近さを記録します。

- 遊び心地の数値は `js/config.js` に集約（風の強さと向き、層の高さ、遅れ、上下の速さ）
- 気球の動きは `js/sim.js`。乱数なし。同じ操作なら同じ場所に降ります
- 見た目 `js/scene.js`、レーダー `js/radar.js`、航跡の絵 `js/track.js`、音 `js/audio.js`、BGM `js/music.js`、20言語の文言 `js/i18n.js`

```bash
npm start   # http://localhost:8080
npm test
```

## Android アプリ

Capacitor でアプリにしたものです（`android/`）。パッケージ名は `jp.techgym.kikyu`。

- 動作確認用の APK（テスト広告）: https://github.com/techgymjp/kikyu/releases/tag/android-latest
- APK を直接: https://github.com/techgymjp/kikyu/releases/latest/download/kikyu.apk

![リリース画面の QR コード](docs/apk-qr.png)

- `main` に push すると、GitHub Actions（`.github/workflows/android.yml`）が APK を作って差し替えます
- 広告は `js/ads.js`。Web 版では何もしません。本番の ID は `js/ads.js` の `production` と `android/app/src/main/res/values/strings.xml` の `admob_app_id` に入れます
- Google Play 用の AAB は、本番の広告 ID と GitHub Secrets の署名鍵がそろうと作られます
- ストアの紹介文と画像は `docs/store/`

| 広告 | 出す場面 |
|---|---|
| バナー | タイトル・遊び方・一時停止・結果（飛んでいる間は出さない） |
| 全画面 | 飛び始め・タイトルへ戻る・一時停止からの再開・もう1回／次へ |
| リワード | ×印を外したとき「着陸の20秒前に戻る」。1回の飛行に1度だけ。使ったことは結果とシェア文に出る |

`vendor/three.slim.js` は three.js 0.180.0 から使う部品だけを esbuild でまとめたものです（MIT）。
部品を増やすときは、`js/scene.js` で使う名前を `export { … } from 'three'` と並べたファイルを esbuild で束ね直します。

## ライセンス

著作権はテックジム株式会社に帰属します（All rights reserved）。許可のない複製・改変・再配布、Web サイトやアプリとしての公開・販売はできません。
テックジムの受講生が学習目的で複製・改変することは許可します（アプリストアでの公開や商用利用は不可）。詳しくは `LICENSE` を見てください。
three.js などのライブラリは、それぞれのライセンスに従います。
