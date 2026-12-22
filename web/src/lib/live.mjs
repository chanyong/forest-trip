// 배포된 데이터보다 새 수집본이 있으면 가져온다(이슈 #58).
// 수집 데이터만 바뀐 커밋은 12시간 구간당 한 번만 배포하므로(scripts/vercel-ignore.mjs), /live/ 로 저장소의 최신 파일을 읽는다(vercel.json rewrites).
// 실패하면 null: 배포된 데이터를 그대로 쓴다.

/** @returns {Promise<{status:object, changes:object[], meta:object}|null>} */
export async function loadNewer(currentAt, fetchFn = fetch) {
  const json = async (name) => {
    const r = await fetchFn(`/live/${name}.json`);
    if (!r.ok) throw new Error(String(r.status));
    return r.json();
  };
  const newer = (x) => Date.parse(x?.generatedAt) > Date.parse(currentAt);
  try {
    // 작은 meta 를 먼저 보고, 새 것이 있을 때만 큰 status 를 받는다
    const meta = await json('meta');
    if (!newer(meta)) return null;
    const [status, changes] = await Promise.all([json('status'), json('changes')]);
    if (!newer(status) || !Array.isArray(status.forests)) return null;
    return { status, changes: changes.items || [], meta };
  } catch {
    return null;
  }
}
