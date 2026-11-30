# AV作品と個人クリエイターの導線分離

## 実装済みの構成

| 入口 | 内容 | URL |
| --- | --- | --- |
| AV作品 | FANZAの作品一覧・絞り込み | `/works` |
| 品番検索 | FANZAの作品検索 | `/search` |
| 個人クリエイター | MyFansのクリエイター一覧・名前検索 | `/creators` |
| クリエイター詳細 | 当該クリエイターの公開作品一覧 | `/creators/myfans/[slug]` |
| 個人作品検索 | MyFansの作品タイトル・クリエイター名検索 | `/creators/works` |

ホームとヘッダーに2つの入口を設け、AV一覧・AV検索・ホームの新着AV作品にMyFansを混在させない。MyFans作品詳細の既存URLは維持し、作品からクリエイターへ戻れるリンクを追加する。検索タブの切り替えは入力語を引き継ぐ。

クリエイター情報と作品は既存の承認済み公開projectionだけを参照する。rawテーブルへのフォールバック、画像取得、DB migration、DB更新はない。名前の一致ではなくcreator slugで集約する。プロフィール画像・紹介文・総作品数はデータが未確認のため作らない。`MYFANS_PUBLIC_ENABLED`が無効なら入口を出さず、新規ページは404とする。

一覧は最大24クリエイター、作品は24件ずつ。クリエイター一覧は最大1,000作品分の名前・slugだけを取得するため、作品の多いクリエイターがいる場合は24名未満になることがある。次ページでは最後に表示したslugの次から読み、クリエイターを重複表示しない。

## 検証（2026-11-30）

- `tests/creator-navigation.test.mjs` と `tests/myfans-public-ui.test.mjs`: 27/27 PASS。
- `npx tsc --noEmit --incremental false`: PASS。
- `git diff --check`: PASS。
- 実Next.js画面＋クラウドChrome、隔離したサンプルデータで確認:
  - クリエイター一覧24名→次ページ6名、重複なし。
  - 名前検索「葵」で該当4名のみ表示。
  - クリエイター詳細24作品→次ページ6作品、重複なし。
  - 作品詳細→クリエイター一覧の戻り道。
  - AV一覧96件・AV検索96件でMyFans混入0。
  - AV検索から個人作品検索への入力語引き継ぎ、個人作品24件・FANZA混入0。
  - 作品詳細の発行URL・大文字小文字・sponsored属性・PR表示を保持。外部リンクのクリック0。
  - デスクトップのレイアウトを視覚確認。

サンプルのブラウザ検証は実データ17件の全件検証を代替しない。モバイル実機、Production環境変数を使ったVercel build、実DBによる新規クリエイター一覧は未検証。Preview専用のSupabase代替、サンプルデータ、起動アダプター、`.env`、`node_modules`は製品差分へ含めない。

再実行:

```sh
node --experimental-strip-types --experimental-vm-modules --test tests/creator-navigation.test.mjs tests/myfans-public-ui.test.mjs
npx tsc --noEmit --incremental false
git diff --check
```

## 本番へ反映する前の重要事項

GitHub main `edadc47f0355ef0379384b0185d66a01a2c806e6` は現在のProductionより古い。本作業ではProduction Sources画面のCTA関連3ファイルの挙動を確認し、ローカル基準commit `dcaf343` に合わせた。これはProduction全体のソース一致を証明するものではない。

確認時のProductionは `dpl_CLbxf5ai39ZBu3Eod27NmekeM9YC`、固定URLは `https://db-web-x-ai-mvp-1.vercel.app`。会話中のProduction候補commit `6eb82ddc675aa0679d6e5485ad4ae2ae7b983560` はGitHubから取得できなかった。

**古いGitHub mainをそのままProductionへデプロイしない。** まず現在のProductionと一致するソースを復元・照合する。その上で `creator-navigation.patch` の導線差分だけを適用し、競合は実コードを確認して解決する。既存のmfco.link対応と主CTA・PR表記を保持する。`cta-baseline-reference.patch` は古いGitHub基準を再現する参考用で、Productionへの追加適用は不要。

適用後は対象テストと型確認、Productionと同じ公開設定のPreviewで一覧・名前検索・詳細・ページ送り・既存17作品のhref/PRを確認する。既存17作品、未設定作品の通常URLフォールバック、未承認作品の404も確認する。短縮リンクは開かない。Production切替はそのPreview確認と承認後に行う。

この作業ではPush、Productionデプロイ、DB書き込み、Chrome拡張操作、アフィリエイト発行を行っていない。

## 実データPreview準備の追記

2026-11-30に、保存済みのProduction限定検索修正（9a20d29由来）を復元し、CTA基準へ統合した。統合基準は `0bc5f21`。上記の「本番ソース照合前」は初版時点の記録である。

Vercel SourcesのCopy出力と、統合基準の14ファイルをSHA-256で照合した。Copy出力で除かれる末尾改行だけを正規化し、14/14一致。対象は今回変更する8つの既存runtimeファイル、検索処理・障害判定・再試行URLの3ファイル、MyFans公開flag・表示モデル・URL判定の3ファイル。本番全ファイルのバイト照合ではない。

検索障害時の再試行UI・HTTP 503・正常0件との区別を保持した状態で、導線変更を再適用した。統合後の対象テストは33/33 PASS、TypeScriptとdiff checkもPASS。

Previewは既存のVercel project `db-web-x-ai-mvp-1` と既存Preview用DB設定を使う。秘密値を新しくコピーしない。MyFans公開flagだけを今回のPreview branchに限定して有効化する予定。Production切替はこの準備の対象外。
