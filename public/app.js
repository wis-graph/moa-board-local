// 모든 페이지가 같이 쓰는 함수 모음

// 카드 색: CSS 클래스 이름 → 화면에 보이는 이름
const CARD_COLORS = {
  butter: "노랑", peach: "살구", mint: "민트",
  sky: "하늘", lilac: "라벤더", paper: "흰색",
};

// 태그를 만든다. 글자는 textContent로 넣어서 HTML로 해석되지 않게 한다.
function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

function toast(message) {
  let box = document.querySelector(".toast");
  if (!box) box = document.body.appendChild(el("div", "toast"));
  box.textContent = message;
  box.classList.add("show");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => box.classList.remove("show"), 2600);
}

function newId() {
  return crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2);
}

// ---------- 저장: Supabase(서버)에 모은다 ----------

// 브라우저용 공개 키로 만든 연결. 누가 무엇을 할 수 있는지는 Supabase의 RLS 규칙이 정한다
const db = supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);

const IMAGE_BUCKET = "card-images";
const MAX_IMAGE_BYTES = 1024 * 1024; // 사진 저장소의 1MB 제한과 같다
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isUuid(text) {
  return UUID_PATTERN.test(text);
}

// ---------- 오류 메시지: 화면에는 한국어만, 영어 원문은 콘솔에만 ----------

const ALREADY_REGISTERED_MESSAGE = "이미 가입된 이메일입니다. 로그인 탭에서 들어오세요.";

function isNetworkFailure(error) {
  return /failed to fetch|network|load failed/i.test(error?.message || "") || error?.status === 0;
}

function toKoreanAuthError(error) {
  const code = error?.code || "";
  const text = (error?.message || "").toLowerCase();
  if (code === "invalid_credentials" || text.includes("invalid login credentials")) return "이메일 또는 비밀번호가 맞지 않습니다.";
  if (code === "user_already_exists" || code === "email_exists" || text.includes("already registered")) return ALREADY_REGISTERED_MESSAGE;
  if (code === "email_not_confirmed" || text.includes("email not confirmed")) return "메일함의 인증 링크를 먼저 눌러 주세요.";
  if (code.includes("rate_limit") || error?.status === 429 || text.includes("rate limit")) return "요청이 많습니다. 잠시 후 다시 시도해 주세요.";
  if (code === "email_address_invalid" || text.includes("invalid email")) return "이메일 주소를 확인해 주세요.";
  if (code === "weak_password") return "비밀번호가 너무 쉽습니다. 다른 비밀번호로 정해 주세요.";
  if (isNetworkFailure(error)) return "네트워크 연결을 확인해 주세요.";
  return "처리하지 못했습니다. 잠시 후 다시 시도해 주세요.";
}

function toKoreanDataError(error) {
  const code = error?.code || "";
  const status = String(error?.statusCode ?? error?.status ?? "");
  const text = (error?.message || "").toLowerCase();
  if (isNetworkFailure(error)) return "네트워크 연결을 확인해 주세요.";
  if (status === "413" || text.includes("exceeded the maximum allowed size")) return "사진이 너무 큽니다. 1MB 이하만 올릴 수 있습니다.";
  if (code === "42501" || status === "403" || text.includes("row-level security")) return "권한이 없거나 보드를 찾을 수 없습니다.";
  if (code === "23514") return "글자 수나 색이 허용 범위를 넘었습니다.";
  if (code === "22P02") return "주소가 올바르지 않습니다.";
  return "서버와 통신하지 못했습니다. 잠시 후 다시 시도해 주세요.";
}

function throwKoreanAuthError(error) {
  console.error(error);
  throw new Error(toKoreanAuthError(error));
}

function throwKoreanDataError(error) {
  console.error(error);
  throw new Error(toKoreanDataError(error));
}

// ---------- 계정 ----------

// 이미 가입된 이메일로 다시 가입하면(이메일 인증을 켠 경우) 오류 대신 identities가 빈 가짜 사용자가 돌아온다
function isAlreadyRegisteredResult(signUpData) {
  return signUpData.user?.identities?.length === 0;
}

// 이 함수들은 실패하면 화면에 그대로 보여 줄 한국어 메시지로 Error를 던진다
// 이메일 인증이 켜져 있으면 가입 직후엔 로그인되지 않는다. 그땐 needsConfirm: true를 붙여 돌려준다
async function signUp(email, password) {
  email = email.trim().toLowerCase();
  if (password.length < 6) throw new Error("비밀번호를 6자 이상으로 정해 주세요.");
  const { data, error } = await db.auth.signUp({
    email,
    password,
    options: { emailRedirectTo: new URL("dashboard.html", location.href).href },
  });
  if (error) throwKoreanAuthError(error);
  if (isAlreadyRegisteredResult(data)) throw new Error(ALREADY_REGISTERED_MESSAGE);
  const user = { id: data.user.id, email };
  return data.session ? user : { ...user, needsConfirm: true };
}

async function signIn(email, password) {
  email = email.trim().toLowerCase();
  const { data, error } = await db.auth.signInWithPassword({ email, password });
  if (error) throwKoreanAuthError(error);
  return { id: data.user.id, email: data.user.email };
}

async function signOut() {
  const { error } = await db.auth.signOut();
  if (error) throwKoreanAuthError(error);
}

async function currentUser() {
  const { data, error } = await db.auth.getSession();
  if (error) console.error(error);
  const user = data?.session?.user;
  return user ? { id: user.id, email: user.email } : null;
}

// ---------- 보드 ----------

// 내 보드, 최신순. 보드마다 card_count(카드 수)를 붙인다
async function listMyBoards(userId) {
  const { data, error } = await db.from("boards")
    .select("*, cards(count)")
    .eq("owner", userId)
    .order("created_at", { ascending: false });
  if (error) throwKoreanDataError(error);
  return data.map(({ cards, ...board }) => ({ ...board, card_count: cards[0]?.count ?? 0 }));
}

async function createBoard({ title, description }) {
  const user = await currentUser();
  if (!user) throw new Error("로그인이 필요합니다");
  const { data, error } = await db.from("boards")
    .insert({ title, description: description || null })
    .select()
    .single();
  if (error) throwKoreanDataError(error);
  return data;
}

// 보드가 없거나 주소(id)가 uuid 모양이 아니면 null
async function getBoard(id) {
  if (!isUuid(id)) return null;
  const { data, error } = await db.from("boards").select("*").eq("id", id).maybeSingle();
  if (error) throwKoreanDataError(error);
  return data;
}

// ---------- 카드 ----------

// ponytail: 최근 300장만 돌려준다. 더 필요하면 "더 보기" 페이지 나누기를 붙인다
async function listCards(boardId) {
  const { data, error } = await db.from("cards")
    .select("*")
    .eq("board_id", boardId)
    .order("created_at", { ascending: false })
    .limit(300);
  if (error) throwKoreanDataError(error);
  return data;
}

// 사진(JPEG data URL)을 보드 폴더에 올리고 누구나 볼 수 있는 주소를 돌려준다
async function uploadCardImage(boardId, dataUrl) {
  let blob;
  try {
    blob = await (await fetch(dataUrl)).blob();
  } catch (err) {
    console.error(err);
    throw new Error("사진을 읽지 못했습니다.");
  }
  if (blob.size > MAX_IMAGE_BYTES) throw new Error("사진이 너무 큽니다. 1MB 이하만 올릴 수 있습니다.");
  const path = `${boardId}/${newId()}.jpg`;
  const { error } = await db.storage.from(IMAGE_BUCKET).upload(path, blob, { contentType: "image/jpeg" });
  if (error) throwKoreanDataError(error);
  return db.storage.from(IMAGE_BUCKET).getPublicUrl(path).data.publicUrl;
}

async function addCard({ board_id, author_name, content, color, image }) {
  const image_url = image ? await uploadCardImage(board_id, image) : null;
  const { data, error } = await db.from("cards")
    .insert({ board_id, author_name, content, color, image_url })
    .select()
    .single();
  if (error) throwKoreanDataError(error);
  return data;
}

// 사진의 공개 주소에서 저장소 안의 경로(<보드id>/<이름>.jpg)를 꺼낸다. 우리 사진 주소가 아니면 null
function storagePathFromPublicUrl(publicUrl) {
  const marker = `/storage/v1/object/public/${IMAGE_BUCKET}/`;
  const at = publicUrl.indexOf(marker);
  if (at < 0) return null;
  return decodeURIComponent(publicUrl.slice(at + marker.length).split("?")[0]);
}

// 카드 사진 파일을 지운다. 실패해도 카드 삭제는 이미 끝났으므로 콘솔에만 남긴다
async function removeCardImage(publicUrl) {
  const path = publicUrl && storagePathFromPublicUrl(publicUrl);
  if (!path) return;
  try {
    const { error } = await db.storage.from(IMAGE_BUCKET).remove([path]);
    if (error) console.error(error);
  } catch (err) {
    console.error(err);
  }
}

// 보드 주인만 지울 수 있다. 주인이 아니면 서버가 오류 없이 0장을 지우므로 그걸로 알아챈다
async function deleteCard(id) {
  const { data, error } = await db.from("cards").delete().eq("id", id).select();
  if (error) throwKoreanDataError(error);
  if (data.length === 0) throw new Error("보드 주인만 지울 수 있습니다");
  await removeCardImage(data[0].image_url);
}

function boardLink(id) {
  return new URL("board.html?id=" + id, location.href).href;
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    toast("링크를 복사했습니다");
  } catch {
    prompt("아래 링크를 복사하세요", text);
  }
}

function timeAgo(iso) {
  const sec = Math.round((new Date(iso) - Date.now()) / 1000);
  const rtf = new Intl.RelativeTimeFormat("ko", { numeric: "auto" });
  for (const [unit, size] of [["day", 86400], ["hour", 3600], ["minute", 60]]) {
    if (Math.abs(sec) >= size) return rtf.format(Math.round(sec / size), unit);
  }
  return "방금";
}
