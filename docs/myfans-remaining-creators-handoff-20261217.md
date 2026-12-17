# 残りのMyFansクリエイター画像：実行用引継ぎ

## ゴールと承認

ユーザーは「残りのクリエイターの画像も、同じように公式プロフィールで確認して取得して、本番に反映していって」と明示承認済み。その後、効率優先でローカルCodexへの分担も了承済み。画像取得・検証・対象branchのPush・Preview・このprojectのProduction反映まで進める。再承認待ちで止める必要はない。

- Repository: `saitoutomoya0425-bot/db-web-x-ai-mvp-1`
- 作業branch: `codex/myfans-remaining-creator-images-20261217`
- 画像追加前の基準commit: `01688f6fd038360cf8c1403764301a2818a5992b`
- 現在の本番・今回の切戻し候補: `dpl_EKQZpS51RCmUDuNMfVdw1Jrvg4NG`
- Vercel team: `okazu-db` / project: `db-web-x-ai-mvp-1`
- 固定URL: `https://db-web-x-ai-mvp-1.vercel.app`
- 既存29クリエイター・47画像、17作品とそのサムネイルを維持する。
- DB書込み、アフィリエイト発行、mainへのマージ、別projectへのデプロイは対象外。

**このbranchは準備済みの取込みツール・対象一覧だけを追加したもの。新規クリエイター画像はまだ0枚。mainからやり直さない。**

## 直近の詰まりと実行環境

WorkのローカルChrome接続は公式プロフィールを表示できたが、`pageAssets.bundle` は `Saving page assets requires a local filesystem`、`downloadMedia` はタイムアウト。クラウドの公式ページ・画像取得はHTTP 403、CDNはCloudflare 1010。これらの失敗を同じ環境で繰り返さない。

前回の画像取得記録は、ユーザーのMac側ChromeとローカルCodexの利用を示す。今回は**ローカルファイル保存ができる既存の承認済みブラウザ接続**で作業する。最初に公式プロフィール1人のavatar/coverの原本を実ファイルで保存し、正常に読めることを確認してから残りへ進む。ツールが提供する保存機能だけを使う。証明書検証の無効化、bot対策の迂回、フィンガープリント変更、private API、Cookie・tokenの抜き出しはしない。ローカルでもアクセス拒否が出た場合は、その項目を保留として理由を残す。

## 対象と公式確認

対象一覧は `docs/myfans-remaining-creator-image-targets-20261217.json`。本番一覧147人から既登録29人を除いた**118人**を保存済み。全体を本番から再取得する必要はない。

`observedProfiles` に6人の公式DOM観測が入っている。`aaaabbbccc`・`akito.uraaka2`・`dbxemv` は前回画像なしだったが、今回avatar/coverが表示された。ただし6人とも画像ファイル取得は未了。URLだけで「取得済み」と扱わない。

各targetの公式プロフィール `https://myfans.jp/<slug>` で、次を観測する。

1. URL pathnameと画面上の `@slug` が完全一致すること。大文字小文字も保持。
2. h1の表示名と、プロフィールのavatar/cover欄を照合する。同名検索で別人へ付け替えない。
3. avatarは当該プロフィールの画像欄、coverは当該プロフィールのヘッダー画像欄から取得する。同一URLが複数回描画されている場合はURLで重複除外。独立した候補が複数なら保留。
4. 作品画像・おすすめ欄・投稿サムネイルは代用しない。画像生成、拡大、再圧縮、cropをしない。
5. 原本bytes、実寸、SHA-256、sourceUrl、観測日時、欠落roleを記録する。

20〜30人ごとにmanifestと原本をローカル保存して中断復帰可能にする。公開プロフィールで確認できない人は理由を記録し、確認できた人の作業を進める。全候補PDFや巨大な比較資料は作らない。

## バッチmanifestの形式

`tmp/myfans-creators-20261217/batch01.json`、画像は同ディレクトリの `assets/` に保存。下は形式例であり、値を実測値へ置き換える。

```json
{
  "schemaVersion": "okazudb-myfans-creator-image-acquisition-v2",
  "id": "myfans-creator-images-remaining-20261217-batch01",
  "approvalRef": "user-approved-remaining-creator-images-production-20261217",
  "targetSlugs": ["emiri_natsukawa"],
  "records": [{
    "slug": "emiri_natsukawa",
    "name": "EMIRI",
    "profileUrl": "https://myfans.jp/emiri_natsukawa",
    "status": "ACQUIRED_PARTIAL",
    "evidence": {
      "pathname": "/emiri_natsukawa",
      "visibleHandle": "@emiri_natsukawa",
      "observedAt": "<実際のISO日時>"
    },
    "avatar": {
      "role": "avatar",
      "uniqueCandidateCount": 1,
      "sourceUrl": "<公式画面から観測したHTTPS画像URL>",
      "fileName": "emiri_natsukawa-avatar.webp",
      "width": 500,
      "height": 500,
      "bytes": 0,
      "sha256": "<保存した原本のSHA-256>"
    }
  }]
}
```

avatar/cover両方なら `ACQUIRED_COMPLETE`、片方なら `ACQUIRED_PARTIAL`。取得できないrecordは `NO_CREATOR_IMAGES`・`NOT_FOUND`・`NEEDS_REVIEW` のいずれかとし、`reason` を必須記録し、画像roleを持たせない。画像がなくても正確なprofileUrl・観測pathname・観測日時を記録する。リダイレクトでpathnameが不一致ならimport対象にせず、別の保留一覧に残す。

拡張子は原本の形式に一致させる。対応形式はjpg/jpeg/webp/png/gif。ファイル名は必ず `<slug>-<role>.<ext>`。avatarの配信パスは `/uploads/users/images/profile/image/` または `/uploads/user/avatar_image/`、coverは `/uploads/users/images/header/image/` または `/uploads/user/banner_image/`。未知の形式・配信パターンは無理に通さず保留。

## 取込みと検証

このbranchにはオフラインの取込み処理とテストを実装済み。依存をすでに導入済みなら再インストールしない。

```sh
node scripts/import-myfans-creator-images.mjs tmp/myfans-creators-20261217/batch01.json tmp/myfans-creators-20261217/assets
node scripts/import-myfans-creator-images.mjs tmp/myfans-creators-20261217/batch01.json tmp/myfans-creators-20261217/assets --apply
node --test tests/myfans-creator-image-import.test.mjs
```

最初のコマンドはdry-run。identity・role・候補数・原本SHA-256・bytes・実寸・実デコード・既存画像の整合性を検証し、どれか不一致なら公開ファイルを書き込まない。`--apply` は確認済みのファイルだけをpublicへコピーし、catalogと取得manifestを追加する。ネットワーク・DB・アフィリエイト処理は一切実行しない。同一manifest・同一bytesの再実行は追加0件となる。既存画像を別画像へ上書きしようとすると停止する。

取得後、`tests/myfans-creator-images.test.mjs` の総数を今回の実測結果に更新する。12/16の「画像なし」という履歴はimmutableな過去の観測として残す。今回の承認manifestで画像が追加されたslugについて、古いテストの「現在もnull」をそのまま要求しない。既存画像のSHAと17作品の関連は維持する。

```sh
node --experimental-strip-types --experimental-vm-modules --test tests/myfans-creator-images.test.mjs tests/myfans-creator-image-import.test.mjs tests/myfans-work-artwork.test.mjs
git diff --check
git status --short
```

変更に関係しないfull lint・full suite・ローカルbuildは行わない。画像とregistryの追加が中心なので、Vercel Previewのビルドを利用する。新しいruntime変更が必要になった場合だけ検証範囲を広げる。

## Git・Preview・Production

1. `git status` と差分を確認し、対象画像、registry、取得manifest、必要なテストだけをstageする。tmp・node_modules・秘密値は含めない。
2. この作業branchへcommit/pushする。GitHub mainは更新しない。
3. 対象commitのPreviewを確認する。MyFans公開flagは既存の検証済みPreviewと同じ設定が必要。別projectへデプロイしない。secretを出力・コピー・保存しない。
4. ファイルの全件検証はローカルで済ませ、Previewではrepresentativeなavatar/cover・片方のみ・画像なし、一覧/詳細を確認する。
5. Productionの現在値と作成中Deploymentを読み取り、二重デプロイを防ぐ。直前の本番Deploymentを切戻し先として記録する。
6. 検証済みPreviewの同じsourceをProduction環境で再ビルドする。キャッシュは使用しない。mainの古いsourceをデプロイしない。
7. `Ready / Production / Current` と固定URLの接続先を確認する。本番の動作確認は既存production access guardに沿った最小代表件数に限定する。
8. 完了commit・Deployment ID・追加人数・画像数・保留人数と理由・切戻し先を報告する。完了まで自律的に続行する。

Vercel本人確認が出た場合はメールを再送し、ユーザーの手元ChromeのVercel入力欄でコードを入力してもらう。小さいクラウド画面での操作や、コードのチャット貼付は求めない。Vercelプラグインを再提案しない。
