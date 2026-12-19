// 1) Dán Firebase config của dự án vào đây.
const firebaseConfig = {
  apiKey: "AIzaSyA0uYE8173QyEiDzy4p0vEV9PQgug57Hc4",
  authDomain: "Yerror-8985c.firebaseapp.com",
  projectId: "error-8985c",
  storageBucket: "error-8985c.firebasestorage.app",
  messagingSenderId: "715016923745",
  appId: "1:715016923745:web:449868232a334be6cbd820",
};

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.5/firebase-app.js";
import { getFirestore, collection, addDoc, query, orderBy, limit, onSnapshot, doc, updateDoc, deleteDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js";
import { getAuth, signInAnonymously } from "https://www.gstatic.com/firebasejs/10.12.5/firebase-auth.js";

const $ = (id) => document.getElementById(id);
const homeScreen = $("homeScreen"), senderScreen = $("senderScreen"), culiScreen = $("culiScreen");
const cells = Array.from({length:15}, (_,i)=>i+1);
let db, userId = null, activeRole = null, selectedCell = null, unsubscribe = null;
let knownIds = new Set(), firstSnapshot = true, audioContext = null, soundEnabled = false, latestRequests = [];

function toast(message) {
  const el = $("toast"); el.textContent = message; el.classList.add("show");
  clearTimeout(toast.timer); toast.timer = setTimeout(()=>el.classList.remove("show"),2600);
}
function showScreen(screen) {
  [homeScreen,senderScreen,culiScreen].forEach(s=>s.classList.add("hidden"));
  screen.classList.remove("hidden");
}
function makeCells(containerId, onPick) {
  const container = $(containerId); container.innerHTML = "";
  cells.forEach(n=>{
    const b=document.createElement("button"); b.className="cell-button"; b.textContent=`Cell ${String(n).padStart(2,"0")}`;
    b.addEventListener("click",()=>onPick(n,b)); container.appendChild(b);
  });
}
function chooseCell(n, button) {
  selectedCell=n;
  document.querySelectorAll(".cell-button").forEach(b=>b.classList.remove("selected"));
  button.classList.add("selected");
  $("selectedCellLabel").textContent=`Cell ${String(n).padStart(2,"0")}`;
  $("requestPanel").classList.remove("hidden");
  document.querySelectorAll('input[name="hand"]').forEach(i=>i.checked=false);
  updateSendButton();
  $("requestPanel").scrollIntoView({behavior:"smooth",block:"nearest"});
}
function updateSendButton() {
  const count=document.querySelectorAll('input[name="hand"]:checked').length;
  $("sendRequest").disabled=!selectedCell||count===0;
  $("sendHint").textContent=count?"Sẵn sàng gửi yêu cầu.":"Chọn ít nhất một vị trí để gửi.";
}
function enterRole(role) {
  activeRole=role; selectedCell=null;
  if(role==="Culi") {
    showScreen(culiScreen);
    return;
  }
  showScreen(senderScreen);
  $("senderTitle").textContent=role==="Collector"?"Lựa chọn Cell của bạn":"Điều phối Cell";
  $("senderEyebrow").textContent=role.toUpperCase()+" WORKSPACE";
  $("senderSubtitle").textContent=role==="Collector"?"Chọn một Cell, sau đó chọn tay cần hỗ trợ.":"Chọn một trong 15 Cell để gửi yêu cầu.";
  $("collectorPicker").classList.toggle("hidden",role!=="Collector");
  $("curatorPicker").classList.toggle("hidden",role!=="Curator");
  $("requestPanel").classList.add("hidden");
  if(role==="Collector") makeCells("collectorCells",(n,b)=>chooseCell(n,b));
  else makeCells("curatorCells",(n,b)=>chooseCell(n,b));
  renderSenderRecent(latestRequests);
}
function formatTime(timestamp) {
  if(!timestamp) return "Vừa gửi";
  const date=timestamp.toDate?timestamp.toDate():new Date(timestamp);
  return date.toLocaleString("vi-VN",{day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"});
}
function renderSenderRecent(items) {
  const own=items.filter(x=>x.sender===activeRole).slice(0,5);
  $("senderRecent").innerHTML=own.length?own.map(x=>`<div class="mini-item"><span><b>Cell ${String(x.cell).padStart(2,"0")}</b> · ${x.hands.join(", ")}</span><small>${formatTime(x.createdAt)}</small></div>`).join(""):'<div class="empty-state">Chưa có thông báo nào.</div>';
}
function renderNotifications(items) {
  const pending=items.filter(x=>!x.confirmedAt).length, done=items.length-pending;
  $("pendingCount").textContent=pending; $("doneCount").textContent=done; $("totalCount").textContent=items.length;
  const list=$("notificationList");
  if(!items.length){list.innerHTML='<div class="empty-state">Chưa có yêu cầu nào được gửi.</div>';return;}
  list.innerHTML=items.map(x=>`
    <article class="notification-card ${x.confirmedAt?'done':'pending'}">
      <div>
        <div class="notice-top"><span class="notice-role ${x.sender==='Curator'?'curator':''}">${escapeHtml(x.sender||"Không rõ")}</span><span class="notice-cell">Cell ${String(x.cell).padStart(2,"0")}</span></div>
        <div class="notice-hands">${(x.hands||[]).map(escapeHtml).join(" + ")}</div>
        <div class="notice-time">Gửi lúc ${formatTime(x.createdAt)}${x.confirmedAt?` · Xác nhận lúc ${formatTime(x.confirmedAt)}`:""}</div>
      </div>
      <div class="notice-actions">
        ${x.confirmedAt?'<span class="done-label">✓ Đã xác nhận</span>':`<button class="confirm-button" data-confirm="${x.id}">✓ Xác nhận</button>`}
        <button class="delete-button" data-delete="${x.id}">Xóa</button>
      </div>
    </article>`).join("");
  list.querySelectorAll("[data-confirm]").forEach(button=>button.addEventListener("click",()=>confirmRequest(button.dataset.confirm)));
  list.querySelectorAll("[data-delete]").forEach(button=>button.addEventListener("click",()=>deleteRequest(button.dataset.delete)));
}
function escapeHtml(value){return String(value).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
async function confirmRequest(id) {
  try { await updateDoc(doc(db,"requests",id),{confirmedAt:serverTimestamp(),confirmedBy:"Culi (Thịnh)"}); toast("Đã xác nhận yêu cầu."); }
  catch(e){console.error(e);toast("Không thể xác nhận. Kiểm tra kết nối hoặc quyền Firestore.");}
}
async function deleteRequest(id) {
  if(!window.confirm("Bạn có chắc muốn xóa thông báo này? Thao tác này không thể hoàn tác."))return;
  try { await deleteDoc(doc(db,"requests",id)); toast("Đã xóa thông báo."); }
  catch(e){console.error(e);toast("Không thể xóa thông báo. Kiểm tra kết nối hoặc quyền Firestore.");}
}
function playAlert() {
  if(!soundEnabled||!audioContext)return;
  const now=audioContext.currentTime;
  [0,0.22].forEach((offset,i)=>{
    const osc=audioContext.createOscillator(), gain=audioContext.createGain();
    osc.type="sine"; osc.frequency.value=i?880:660;
    gain.gain.setValueAtTime(0.0001,now+offset); gain.gain.exponentialRampToValueAtTime(0.16,now+offset+0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001,now+offset+0.16);
    osc.connect(gain);gain.connect(audioContext.destination);osc.start(now+offset);osc.stop(now+offset+0.18);
  });
}
async function enableSound() {
  try {
    const AudioCtx=window.AudioContext||window.webkitAudioContext;
    audioContext=new AudioCtx(); await audioContext.resume(); soundEnabled=true;
    $("soundStatus").textContent="Âm thanh cảnh báo đã bật";
    $("soundStatus").previousElementSibling.classList.add("enabled");
    $("enableSound").textContent="♫ Đã bật âm thanh";
    playAlert();
  } catch(e){toast("Trình duyệt chưa cho phép phát âm thanh.");}
}
async function sendRequest() {
  const hands=[...document.querySelectorAll('input[name="hand"]:checked')].map(i=>i.value);
  if(!selectedCell||!hands.length)return;
  $("sendRequest").disabled=true;
  try {
    await addDoc(collection(db,"requests"),{sender:activeRole,cell:selectedCell,hands,createdAt:serverTimestamp(),confirmedAt:null,confirmedBy:null,senderUid:userId});
    toast(`Đã gửi yêu cầu Cell ${String(selectedCell).padStart(2,"0")}.`);
    selectedCell=null;
    document.querySelectorAll(".cell-button").forEach(b=>b.classList.remove("selected"));
    document.querySelectorAll('input[name="hand"]').forEach(i=>i.checked=false);
    $("requestPanel").classList.add("hidden");
  } catch(e) {console.error(e);toast("Gửi thất bại. Kiểm tra cấu hình Firebase.");}
  finally {updateSendButton();}
}
function subscribeRequests() {
  if(unsubscribe)unsubscribe();
  const q=query(collection(db,"requests"),orderBy("createdAt","desc"),limit(100));
  unsubscribe=onSnapshot(q,snapshot=>{
    const items=snapshot.docs.map(d=>({id:d.id,...d.data()}));
    if(!firstSnapshot) {
      snapshot.docChanges().forEach(change=>{
        if(change.type==="added"&&!knownIds.has(change.doc.id)) {
          const item=change.doc.data();
          if(item.senderUid!==userId){playAlert();if(activeRole==="Culi")toast(`Yêu cầu mới: Cell ${String(item.cell).padStart(2,"0")}`);}
        }
      });
    }
    snapshot.docs.forEach(d=>knownIds.add(d.id));
    firstSnapshot=false; latestRequests=items;
    renderNotifications(items); if(activeRole!=="Culi")renderSenderRecent(items);
    $("connectionText").textContent="Đã đồng bộ";
    $("connectionText").previousElementSibling.classList.add("online");
  },error=>{
    console.error(error);$("connectionText").textContent="Lỗi đồng bộ";toast("Không thể đọc dữ liệu Firestore. Kiểm tra Firestore Rules.");
  });
}
async function init() {
  try {
    if(firebaseConfig.apiKey==="YOUR_API_KEY") {
      $("connectionText").textContent="Chưa cấu hình Firebase";
      toast("Hãy cấu hình Firebase theo file README trước khi sử dụng.");
      return;
    }
    const app=initializeApp(firebaseConfig);db=getFirestore(app);
    const auth=getAuth(app);const credential=await signInAnonymously(auth);userId=credential.user.uid;
    $("connectionText").textContent="Đã kết nối";
    subscribeRequests();
  } catch(e){console.error(e);$("connectionText").textContent="Chưa kết nối";toast("Kết nối Firebase thất bại. Kiểm tra cấu hình và Anonymous Auth.");}
}
document.querySelectorAll("[data-role]").forEach(b=>b.addEventListener("click",()=>enterRole(b.dataset.role)));
$("backHome").addEventListener("click",()=>{activeRole=null;showScreen(homeScreen);});
$("backHomeCuli").addEventListener("click",()=>{activeRole=null;showScreen(homeScreen);});
$("homeButton").addEventListener("click",e=>{e.preventDefault();activeRole=null;showScreen(homeScreen);});
document.querySelectorAll('input[name="hand"]').forEach(i=>i.addEventListener("change",updateSendButton));
$("sendRequest").addEventListener("click",sendRequest);
$("enableSound").addEventListener("click",enableSound);
init();