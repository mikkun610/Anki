# Anki

オフラインで使える暗記カードのPWA。GitHub Pages でそのまま公開できる。

- `index.html` — アプリ本体（画面・出題・保存の仕組み。科目には依存しない）
- `decks/index.json` — 単語帳の一覧。ここに載せたものが右上のメニューに出る
- `decks/*.json` — 単語帳1冊につき1ファイル
- `service-worker.js` — オフライン用。単語帳と、その中で使う画像も自動でキャッシュする

学習記録は端末内（localStorage と IndexedDB）に単語帳ごとに保存する。

## 単語帳を追加する

1. `decks/<id>.json` を作る（形式は下）
2. `decks/index.json` に `{"id": "<id>", "title": "表示名", "file": "<id>.json"}` を足す
3. 画像を使うなら `decks/<id>/` に置き、カードにはサイトのトップからのパスを書く（例 `decks/chem/ethanol.svg`）
4. 中身を変えたら `service-worker.js` の `CACHE` の番号を上げる（習熟度タブの「最新版に更新」は、上げ忘れてもサイトの中身にそろえる）

## 単語帳の形式

```json
{
  "format": 1,
  "id": "kobun",
  "title": "古文単語",
  "description": "右上に単語帳が1つしかないときに表示する説明",
  "labels": {"item": "単語", "counter": "語", "list": "単語一覧"},
  "fields": [
    {"key": "word", "label": "単語"},
    {"key": "meaning", "label": "意味"},
    {"key": "structure", "label": "構造式", "type": "image"}
  ],
  "section": {"field": "chapter", "label": "出題範囲", "all": "全範囲"},
  "category": {"field": "group", "label": "品詞", "all": "全品詞"},
  "choiceGroup": "group",
  "choiceFallback": true,
  "modes": [
    {"id": "main", "label": "単語→意味", "prompt": "word", "ask": ["meaning"]}
  ],
  "choiceExclusions": {"meaning": [[3, 8]]},
  "cards": [
    {"id": 1, "chapter": "1章", "group": "動詞", "word": "あくがる", "meaning": "さまよい出る"}
  ]
}
```

| 項目 | 意味 |
| --- | --- |
| `fields` | カードの項目。1つ目が見出し（一覧・同じ語のまとめ方に使う）。`type` は `text`（省略時）か `image`。`hidden: true` は画面に出さない |
| `modes` | 出題のしかた。`prompt` に見せる項目、`ask` に答えさせる項目を順に書く。複数あると「学習モード」で切り替えられ、習熟度は別管理 |
| `section` / `category` | 絞り込み用。カードのどの値で分けるか（省略可） |
| `choiceGroup` | 四択の誤答を同じ値のカードから選ぶ（品詞など）。足りないとき `choiceFallback: true` なら他から補う |
| `choiceExclusions` | 項目ごとに、互いを誤答にしないカードIDの組（意味が近すぎるものなど）。`modes` の中に書くと、そのモードだけに効く |
| `choiceNear` | 項目ごとに、互いを四択に1〜2個だけ優先して混ぜるカードIDの組（対義語など、見分けたいもの）。書き方は `choiceExclusions` と同じで、`modes` の中にも書ける。両方に当てはまる組は `choiceExclusions` が勝つ |
| `cards[].id` | 学習記録と結びつく番号。**一度決めたら変えない**。追加は末尾に新しい番号で |
| `storageKey` | 保存キーを固定したいときだけ（漢文は旧版の記録を引き継ぐために使用） |
| `oldValues` | 値を直したカードの、直す前の値（`{"カードid": {"項目": ["前の値"]}}`）。古い版で「修正」を保存した端末にも訂正を届けるために使う |
| `examples` / `exampleReveal` | 例文モード用。`modes` に `"prompt": "example"` を置く。`text` の `{{}}` は見出し語、`{{形}}` は別の形、`{{漢字|読み}}` はタップすると読みが出る形（読みは記録に影響しない） |

「順番どおり」では復習日が来た語を先に出す。問題と一覧は、見ている所の少し先まで順に描き足す。例文モードで例文がないカードは、見出し語を出す。書き下し・全文訳は例文のすぐ下に最初から場所を取っておき、答えるまで見えない。ほかに答えたあとに出るもの（色、次の問題）は、押した所より下に足す。上の高さを変えると画面がずれる。

出題ルール：四択で正解 → 次から自己採点（思い出せたか）。`ask` の項目をすべて自力で正解した日に定着+1。復習は 翌日 → 1週間後 → 以後1か月ごと。間違えたら0回に戻る。日付は日本時間の朝4時で切り替わる。
