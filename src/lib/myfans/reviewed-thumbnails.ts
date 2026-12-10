import { isCanonicalMyFansPostUrl } from "./publication.ts";

export type ReviewedMyFansThumbnail = {
  postId: string;
  canonicalUrl: string;
  sha256: string;
  width: number;
  height: number;
  approvalRef: string;
};

export type MyFansThumbnail = {
  src: string;
  width: number;
  height: number;
};

// Exact user-supplied final thumbnails, verified against the 17-work manifest.
// Original bytes are retained; the text-only importer and DB projection are unchanged.
export const reviewedMyFansThumbnails: readonly ReviewedMyFansThumbnail[] = [
  {
    "postId": "014f7f69-1017-44b4-b204-b7ff1563aef7",
    "canonicalUrl": "https://myfans.jp/posts/014f7f69-1017-44b4-b204-b7ff1563aef7",
    "sha256": "4abd7eb0de8deda311d93f0e9f227f1f8c22886ab55ab46eb595de615e0f4e4d",
    "width": 756,
    "height": 756,
    "approvalRef": "user-supplied-final-thumbnails-20261210"
  },
  {
    "postId": "081f7519-01f5-4017-90d3-05b3a6ea409d",
    "canonicalUrl": "https://myfans.jp/posts/081f7519-01f5-4017-90d3-05b3a6ea409d",
    "sha256": "f6b2b2a484ca897cc0f7c304e52574d242c4ec960c3d3c35d2515cdd562f9e10",
    "width": 756,
    "height": 756,
    "approvalRef": "user-supplied-final-thumbnails-20261210"
  },
  {
    "postId": "083f8879-e48f-4177-b40d-9e49ec4da9c3",
    "canonicalUrl": "https://myfans.jp/posts/083f8879-e48f-4177-b40d-9e49ec4da9c3",
    "sha256": "1c62ba7bb15cf6a9678ad3b1131de1afbd728b53bf8b94e54b696a1b9dd68c04",
    "width": 756,
    "height": 756,
    "approvalRef": "user-supplied-final-thumbnails-20261210"
  },
  {
    "postId": "109bbfa0-0c9b-4ba4-a294-8c2f580195b8",
    "canonicalUrl": "https://myfans.jp/posts/109bbfa0-0c9b-4ba4-a294-8c2f580195b8",
    "sha256": "8f2a684cf1dd1ea5e5279aa2b3b1d324c31b6d32e4c7d6699df521ddec7c4a24",
    "width": 756,
    "height": 756,
    "approvalRef": "user-supplied-final-thumbnails-20261210"
  },
  {
    "postId": "12d10c40-91ee-464d-a0db-a21c3b10b5d7",
    "canonicalUrl": "https://myfans.jp/posts/12d10c40-91ee-464d-a0db-a21c3b10b5d7",
    "sha256": "219ea3972e169db8113311c047354a6c2aed89f3954f673cf3e113d6b4f9fb03",
    "width": 756,
    "height": 756,
    "approvalRef": "user-supplied-final-thumbnails-20261210"
  },
  {
    "postId": "190fb19d-d0ef-4567-936a-e6256e0a1598",
    "canonicalUrl": "https://myfans.jp/posts/190fb19d-d0ef-4567-936a-e6256e0a1598",
    "sha256": "668dc1e79dc15ff552265b191cc89429ae5ed21c2977da2f204a28e235f5b44d",
    "width": 756,
    "height": 756,
    "approvalRef": "user-supplied-final-thumbnails-20261210"
  },
  {
    "postId": "1a0f7120-2958-40ea-a519-ecb4ba36a7f3",
    "canonicalUrl": "https://myfans.jp/posts/1a0f7120-2958-40ea-a519-ecb4ba36a7f3",
    "sha256": "e621312d6e27040fa3d45ddaf9d700a922927a28e20310aedbde9f77f4833e56",
    "width": 756,
    "height": 756,
    "approvalRef": "user-supplied-final-thumbnails-20261210"
  },
  {
    "postId": "1c57bc0f-83ab-41a8-b3e3-4e025736ee25",
    "canonicalUrl": "https://myfans.jp/posts/1c57bc0f-83ab-41a8-b3e3-4e025736ee25",
    "sha256": "79d86d50e066d6ae1089457628c320d9b531e28438ef11ad93acda4682f301ea",
    "width": 756,
    "height": 756,
    "approvalRef": "user-supplied-final-thumbnails-20261210"
  },
  {
    "postId": "2b2b9e6a-cff6-4582-a877-c39f4ca6d42b",
    "canonicalUrl": "https://myfans.jp/posts/2b2b9e6a-cff6-4582-a877-c39f4ca6d42b",
    "sha256": "d1258060d7fa815fa17dfb2ec63df76c32e945b13f926aab8a41d00c05433320",
    "width": 756,
    "height": 756,
    "approvalRef": "user-supplied-final-thumbnails-20261210"
  },
  {
    "postId": "594b8020-7883-446b-85d4-5b29851ad675",
    "canonicalUrl": "https://myfans.jp/posts/594b8020-7883-446b-85d4-5b29851ad675",
    "sha256": "dc0678688a68ff0e2ad5347d8c93c8714156e45d90f1827361d64fd092d17271",
    "width": 756,
    "height": 756,
    "approvalRef": "user-supplied-final-thumbnails-20261210"
  },
  {
    "postId": "70c05340-abca-4bb1-a850-3c7641d8f2b7",
    "canonicalUrl": "https://myfans.jp/posts/70c05340-abca-4bb1-a850-3c7641d8f2b7",
    "sha256": "21c36786dc4364c5773f1103ad6da5b440e5c3bb5a030a1bec9a6502c6f3692f",
    "width": 756,
    "height": 756,
    "approvalRef": "user-supplied-final-thumbnails-20261210"
  },
  {
    "postId": "775369aa-edc6-4613-8dd0-a06df9bce22d",
    "canonicalUrl": "https://myfans.jp/posts/775369aa-edc6-4613-8dd0-a06df9bce22d",
    "sha256": "db53a061a999ae6239598093bafaa23be841e9a752978f1a44a824bea245b9f8",
    "width": 756,
    "height": 756,
    "approvalRef": "user-supplied-final-thumbnails-20261210"
  },
  {
    "postId": "7f7e0c15-f0b0-43e8-bfbf-d1caefa2f625",
    "canonicalUrl": "https://myfans.jp/posts/7f7e0c15-f0b0-43e8-bfbf-d1caefa2f625",
    "sha256": "e4835bfe9076bf532ed0111913ae87ae0392d275b170a50981f7bf97e86dc38f",
    "width": 756,
    "height": 756,
    "approvalRef": "user-supplied-final-thumbnails-20261210"
  },
  {
    "postId": "8024b6da-736c-4f7e-9d7f-54dee3b1542b",
    "canonicalUrl": "https://myfans.jp/posts/8024b6da-736c-4f7e-9d7f-54dee3b1542b",
    "sha256": "a75bc3161079df1d5acc82edc3a640c336d1a2de6a4ddd737502eb7f0a3015f4",
    "width": 756,
    "height": 756,
    "approvalRef": "user-supplied-final-thumbnails-20261210"
  },
  {
    "postId": "88b8d8b9-1a3f-4e1e-ac23-1e4612f642b9",
    "canonicalUrl": "https://myfans.jp/posts/88b8d8b9-1a3f-4e1e-ac23-1e4612f642b9",
    "sha256": "d24da91c4084357991d2ee10252c9be00c63f506a3493534cd597a464e244584",
    "width": 756,
    "height": 756,
    "approvalRef": "user-supplied-final-thumbnails-20261210"
  },
  {
    "postId": "93fd6e6e-8387-40c5-af55-2fcefe7961c0",
    "canonicalUrl": "https://myfans.jp/posts/93fd6e6e-8387-40c5-af55-2fcefe7961c0",
    "sha256": "58b19538f3ac9dfe6d96732eed2942fbc868f069e8a739cf60a90661e7aab9de",
    "width": 756,
    "height": 756,
    "approvalRef": "user-supplied-final-thumbnails-20261210"
  },
  {
    "postId": "ae6e69ec-07bd-404e-a65a-2a8fd0b35ff2",
    "canonicalUrl": "https://myfans.jp/posts/ae6e69ec-07bd-404e-a65a-2a8fd0b35ff2",
    "sha256": "eedf76a20124c054ec4c1480c33993a0b8cb592c102ac889869838760a807966",
    "width": 756,
    "height": 756,
    "approvalRef": "user-supplied-final-thumbnails-20261210"
  }
];

export function resolveMyFansThumbnail(
  postId: string,
  canonicalUrl: string,
  records: readonly ReviewedMyFansThumbnail[] = reviewedMyFansThumbnails,
): MyFansThumbnail | null {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(postId)
    || !isCanonicalMyFansPostUrl(canonicalUrl, postId)) return null;
  const matches = records.filter(record => record.postId === postId);
  if (matches.length !== 1) return null;
  const record = matches[0];
  if (record.canonicalUrl !== canonicalUrl
    || !/^[0-9a-f]{64}$/.test(record.sha256)
    || !record.approvalRef.trim()
    || !Number.isSafeInteger(record.width) || record.width < 1 || record.width > 8192
    || !Number.isSafeInteger(record.height) || record.height < 1 || record.height > 8192) return null;
  return {
    src: `/images/myfans/${postId}.${record.sha256}.webp`,
    width: record.width,
    height: record.height,
  };
}
