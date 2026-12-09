# MyFans作品カードの画像表示準備・UI調整（2026-12-09）

## 確認できたこと

- 現在のcollector importerは画像URL・avatar・thumbnailを取り込まず、thumbnail_urlをnullにする。
- 承認済み公開projectionの型には画像フィールドがなく、従来UIも画像なしに固定されている。
- ユーザーより、保存済み画像・UUIDとの対応データはまだ用意していないとの回答。
- この環境では実DBの画像列を直接照会していない。全DBに画像が存在しないという判定ではない。

## 今回の変更

- 一覧・詳細で共通の画像表示部品を使用。未掲載・読込失敗は画像なし表示に戻る。
- 本物の画像の代用として人型アイコンや別作品の画像を表示しない。
- 画像の縦横比を保持し、無条件crop・引き伸ばしをしない。
- MyFans一覧をスマホ2列、タブレット3列、デスクトップ4列とし、価格・2行タイトル・クリエイター名を整理。
- クリエイターページの小画面の余白とアイコンサイズを縮小。詳細の固定420px空白を除去。
- FANZAの列数・間隔・画像処理は維持。
- 作品identityとcanonical URLを照合した承認済みローカル画像だけを解決する入口を追加。現在の登録画像数は0件。
- DB migration・DB更新・collector変更・作品追加・Production反映は行わない。

## 実画像の追加に必要なデータ

作品UUID、canonical URL、利用できる原画像、掲載候補の確認記録が必要。画像が未提供の状態でURLを推測したり、別作品画像を転用したりしない。

確認済み画像はWebPとして `public/images/myfans/<UUID>.<SHA-256>.webp` に置き、`src/lib/myfans/reviewed-thumbnails.ts` へ正しい寸法・承認記録とともに追加する。配置後に次で実ファイルのhashと形式をオフライン検証する。

```sh
node --experimental-strip-types scripts/check-myfans-thumbnail-assets.mjs
```

これは作品ごとの手動レビュー済み画像を受け取るための入口であり、画像収集・自動承認の仕組みではない。現時点で実作品のサムネイル掲載は未完了。

## 検証

- 直接関連するNode/Reactテスト: 37/37 PASS（既存33件＋画像表示4件）。
- TypeScript: PASS。
- 変更対象7 runtimeファイルのESLint: PASS。
- asset検証: 登録0・検証0・HTTP通信0・DB書込み0。
- 隔離UI確認環境は製品ソースのコピーと架空4ケースのみ。製品差分にfixtureは含まない。
- ローカルNext起動は `uv_interface_addresses` エラー。クラウドブラウザでも既存localhostタブの取得がURLポリシーにより拒否。迂回せず、狭幅画面・画像エラー後の実ブラウザ確認は未完了。
- 画像部品のSSR試験は実ブラウザでの画像読込みやスマホ実機検証の代替としない。
