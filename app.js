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
import { getFirestore, collection, addDoc, query, orderBy, limit, onSnapshot, doc, updateDoc, deleteDoc, setDoc, getDocs, writeBatch, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js";
import { getAuth, signInAnonymously } from "https://www.gstatic.com/firebasejs/10.12.5/firebase-auth.js";

const $ = (id) => document.getElementById(id);
const homeScreen = $("homeScreen"), senderScreen = $("senderScreen"), culiScreen = $("culiScreen"), adminScreen = $("adminScreen");
let cells = [];
let db, userId = null, activeRole = null, selectedCell = null, unsubscribe = null;
let knownIds = new Set(), firstSnapshot = true, audioContext = null, soundEnabled = false, latestRequests = [];
const soundPreferenceKey = "culiSoundEnabled";
let notificationsEnabled = false;
let collectorAssignments = {}, curatorAssignments = {}, unsubscribeAssignments = null, unsubscribeCurators = null;
let selectedCurator = null;
let curatorImages=[];
let assignmentsLoaded=false;
let passwordRequiredRole=null;

function saveAssignmentsLocally(assignments) {
  try { localStorage.setItem("collectorAssignments",JSON.stringify(assignments)); }
  catch(e) { console.warn("Không thể lưu phân công vào localStorage.",e); }
}
function saveCuratorsLocally(curators) {
  try { localStorage.setItem("curatorAssignments",JSON.stringify(curators)); }
  catch(e) { console.warn("Không thể lưu danh sách Curator.",e); }
}
function refreshCells() {
  cells=Object.keys(collectorAssignments)
    .map(Number)
    .filter(cell=>Number.isSafeInteger(cell)&&cell>=1&&(collectorAssignments[cell]||"").trim())
    .sort((a,b)=>a-b);
}
function nextCellNumber() {
  return Math.max(0,...cells)+1;
}
function loadLocalAssignments() {
  try {
    const saved=JSON.parse(localStorage.getItem("collectorAssignments")||"{}");
    Object.entries(saved).forEach(([cell,name])=>{
      const number=Number(cell);
      if(Number.isSafeInteger(number)&&number>=1&&typeof name==="string")collectorAssignments[number]=name.trim();
    });
    refreshCells();
    const savedCurators=JSON.parse(localStorage.getItem("curatorAssignments")||"{}");
    Object.entries(savedCurators).forEach(([id,name])=>{
      if(typeof name==="string"&&name.trim())curatorAssignments[id]=name.trim();
    });
  } catch(e) { console.warn("Không thể đọc phân công local.",e); }
}

function toast(message) {
  const el = $("toast"); el.textContent = message; el.classList.add("show");
  clearTimeout(toast.timer); toast.timer = setTimeout(()=>el.classList.remove("show"),2600);
}
let adminNoticeResolver=null;
function showAdminNotice(message,confirmation=false) {
  const modal=$("adminNoticeModal");
  if(adminNoticeResolver)closeAdminNotice(false);
  $("adminNoticeTitle").textContent=confirmation?"Xác nhận thao tác":"Thông báo Admin";
  $("adminNoticeMessage").textContent=message;
  $("adminNoticeIcon").textContent=confirmation?"?":"✓";
  $("cancelAdminNotice").classList.toggle("hidden",!confirmation);
  $("confirmAdminNotice").textContent=confirmation?"Xác nhận":"Đóng";
  $("adminNoticeModal").setAttribute("role",confirmation?"alertdialog":"dialog");
  $("adminNoticeModal").querySelector(".admin-notice-actions").classList.toggle("single",!confirmation);
  modal.classList.remove("hidden");
  if(!confirmation)return;
  return new Promise(resolve=>{adminNoticeResolver=resolve;});
}
function closeAdminNotice(accepted=false) {
  $("adminNoticeModal").classList.add("hidden");
  if(adminNoticeResolver){
    const resolve=adminNoticeResolver;
    adminNoticeResolver=null;
    resolve(accepted);
  }
}
function showScreen(screen) {
  [homeScreen,senderScreen,culiScreen,adminScreen].forEach(s=>s.classList.add("hidden"));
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
  if(button)button.classList.add("selected");
  const assignment=collectorAssignments[n];
  $("selectedCellLabel").textContent=assignment?`Cell ${String(n).padStart(2,"0")} · ${assignment}`:`Cell ${String(n).padStart(2,"0")}`;
  $("requestPanel").classList.remove("hidden");
  if(activeRole==="Curator"){
    $("curatorDetails").classList.remove("hidden");
  }else{
    $("curatorDetails").classList.add("hidden");
  }
  document.querySelectorAll('input[name="hand"]').forEach(i=>i.checked=false);
  updateSendButton();
  $("requestPanel").scrollIntoView({behavior:"smooth",block:"nearest"});
}
function updateSendButton() {
  const count=document.querySelectorAll('input[name="hand"]:checked').length;
  const collectorName=activeRole==="Collector"?(collectorAssignments[selectedCell]||"").trim():((collectorAssignments[selectedCell]||"").trim());
  const name=activeRole==="Curator"?selectedCurator&&collectorName:collectorName;
  $("sendRequest").disabled=!selectedCell||!name||count===0;
  $("sendHint").textContent=count?"Sẵn sàng gửi yêu cầu.":"Chọn ít nhất một vị trí để gửi.";
}
function openRolePasswordModal(role) {
  passwordRequiredRole=role;
  const roleName=role==="Culi"?"Culi":"Admin";
  $("adminPasswordTitle").textContent=`Xác thực ${roleName}`;
  $("adminPasswordDescription").textContent=`Nhập mật khẩu để truy cập vai trò ${roleName}.`;
  $("adminPasswordLabel").textContent=`Mật khẩu ${roleName}`;
  $("adminPasswordModal").classList.remove("hidden");
  $("adminPassword").value="";
  $("adminPasswordError").textContent="";
  $("adminPassword").focus();
}
function closeAdminPasswordModal() {
  $("adminPasswordModal").classList.add("hidden");
  $("adminPassword").value="";
  $("adminPasswordError").textContent="";
  passwordRequiredRole=null;
  activeRole=null;
}
function authenticateProtectedRole() {
  if(!passwordRequiredRole||$("adminPassword").value!=="0000")return false;
  const role=passwordRequiredRole;
  $("adminPasswordModal").classList.add("hidden");
  $("adminPassword").value="";
  $("adminPasswordError").textContent="";
  passwordRequiredRole=null;
  activeRole=role;
  if(role==="Admin"){
    showScreen(adminScreen);
    renderAdminAssignments();
  }else if(role==="Culi"){
    showScreen(culiScreen);
    void restoreSoundPreference();
  }
  return true;
}
function submitAdminPassword(event) {
  event.preventDefault();
  if(authenticateProtectedRole())return;
  $("adminPasswordError").textContent="Mật khẩu không đúng.";
  $("adminPassword").select();
}
function enterRole(role) {
  selectedCell=null; selectedCurator=null;
  if(role==="Admin"||role==="Culi") {activeRole=null;openRolePasswordModal(role);return;}
  activeRole=role;
  showScreen(senderScreen);
  $("senderTitle").textContent=role==="Collector"?"Lựa chọn Cell của bạn":"Điều phối Cell";
  $("senderEyebrow").textContent=role.toUpperCase()+" WORKSPACE";
  $("senderSubtitle").textContent=role==="Collector"?"Chọn một Cell đã được phân công và vị trí cần hỗ trợ.":"Chọn tên Curator rồi chọn Cell có Collector phụ trách.";
  $("collectorPicker").classList.toggle("hidden",role!=="Collector");
  $("curatorPicker").classList.toggle("hidden",role!=="Curator");
  $("curatorPersonPicker").classList.toggle("hidden",role!=="Curator");
  $("collectorNamePanel").classList.add("hidden");
  $("requestPanel").classList.add("hidden");
  $("curatorDetails").classList.add("hidden");
  resetCuratorDetails();
  if(role==="Collector") {
    $("collectorPicker").classList.remove("hidden");
    renderCollectorCellGrid();
  } else {
    renderCuratorPersonGrid();
    renderCuratorCellGrid();
  }
  updateSendButton();
  renderSenderRecent(latestRequests);
}
function renderCollectorCellGrid() {
  const grid=$("collectorCells");
  if(!grid)return;
  grid.innerHTML="";
  cells.forEach(n=>{
    const name=(collectorAssignments[n]||"").trim();
    if(!name)return;
    const button=document.createElement("button");
    button.className="cell-button";
    button.innerHTML=`<b>Cell ${String(n).padStart(2,"0")}</b><small>${escapeHtml(name)}</small>`;
    button.addEventListener("click",()=>{resetCuratorDetails();chooseCell(n,button);});
    grid.appendChild(button);
  });
  if(!grid.children.length)grid.innerHTML='<div class="empty-state">Chưa có Collector nào được thêm.</div>';
}
function renderCuratorPersonGrid() {
  const grid=$("curatorPersonGrid");
  if(!grid)return;
  grid.innerHTML="";
  Object.entries(curatorAssignments).forEach(([,value])=>{
    const name=(value||"").trim();
    if(!name)return;
    const button=document.createElement("button");
    button.className="cell-button curator-button";
    button.innerHTML=`<b>${escapeHtml(name)}</b>`;
    button.addEventListener("click",()=>{
      selectedCurator=name;
      grid.querySelectorAll(".curator-button").forEach(b=>b.classList.remove("selected"));
      button.classList.add("selected");
      selectedCell=null;
      $("requestPanel").classList.add("hidden");
      renderCuratorCellGrid();
      updateSendButton();
    });
    grid.appendChild(button);
  });
  if(!grid.children.length)grid.innerHTML='<div class="empty-state">Chưa có Curator nào được thêm.</div>';
}
function renderCuratorCellGrid() {
  const grid=$("curatorCells");
  if(!grid)return;
  grid.innerHTML="";
  cells.forEach(n=>{
    const name=(collectorAssignments[n]||"").trim();
    if(!name)return;
    const button=document.createElement("button");
    button.className="cell-button";
    button.disabled=!selectedCurator;
    button.innerHTML=`<b>Cell ${String(n).padStart(2,"0")}</b><small>${escapeHtml(name)}</small>`;
    button.addEventListener("click",()=>{resetCuratorDetails();chooseCell(n,button);});
    grid.appendChild(button);
  });
  if(!grid.children.length)grid.innerHTML='<div class="empty-state">Chưa có Collector nào được phân công.</div>';
}
function renderAdminAssignments() {
  const grid=$("adminAssignmentGrid");
  if(!grid)return;
  const assignedCells=cells.filter(n=>(collectorAssignments[n]||"").trim());
  grid.innerHTML=assignedCells.length?assignedCells.map(n=>`
    <div class="assignment-row">
      <span>Cell ${String(n).padStart(2,"0")}</span>
      <input class="text-input assignment-name" data-cell="${n}" data-original-name="${escapeHtml(collectorAssignments[n]||"")}" type="text" maxlength="80" value="${escapeHtml(collectorAssignments[n]||"")}" aria-label="Tên Collector Cell ${String(n).padStart(2,"0")}" placeholder="Tên Collector" autocomplete="off">
      <button class="remove-entry-button" type="button" data-remove-cell="${n}" aria-label="Xóa Collector Cell ${n}">×</button>
      <button class="save-entry-button" type="button" data-save-cell="${n}" aria-label="Lưu Collector Cell ${n}" title="Lưu thay đổi" disabled>Lưu</button>
    </div>`).join(""):'<div class="empty-state">Chưa có Collector nào được thêm.</div>';
  const curatorGrid=$("adminCuratorGrid");
  const assignedCurators=Object.entries(curatorAssignments).filter(([,name])=>typeof name==="string"&&name.trim());
  if(curatorGrid)curatorGrid.innerHTML=assignedCurators.length?assignedCurators.map(([id,name])=>`
    <div class="assignment-row">
      <span>Curator</span>
      <input class="text-input curator-name" data-curator-id="${escapeHtml(id)}" type="text" maxlength="80" value="${escapeHtml(name)}" aria-label="Tên Curator ${escapeHtml(name)}" placeholder="Tên Curator" autocomplete="off">
      <button class="remove-entry-button" type="button" data-remove-curator="${escapeHtml(id)}" aria-label="Xóa Curator">×</button>
    </div>`).join(""):'<div class="empty-state">Chưa có Curator nào được thêm.</div>';
  $("addCollector").disabled=!assignmentsLoaded;
  grid.querySelectorAll(".assignment-name").forEach(input=>{
    const saveButton=grid.querySelector(`[data-save-cell="${input.dataset.cell}"]`);
    input.addEventListener("input",()=>{saveButton.disabled=input.value.trim()===input.dataset.originalName;});
    saveButton.addEventListener("click",()=>saveCollectorAssignment(Number(input.dataset.cell),input,saveButton));
  });
  grid.querySelectorAll("[data-remove-cell]").forEach(button=>button.addEventListener("click",()=>removeCollector(Number(button.dataset.removeCell))));
  curatorGrid.querySelectorAll("[data-remove-curator]").forEach(button=>button.addEventListener("click",()=>removeCurator(button.dataset.removeCurator)));
}
async function saveCollectorAssignment(cell,input,button) {
  if(!db){toast("Firebase chưa sẵn sàng.");return;}
  const name=input.value.trim();
  if(!name){toast("Tên Collector không được để trống. Dùng nút xóa để xóa mục này.");return;}
  button.disabled=true;
  try {
    await setDoc(doc(db,"assignments",String(cell)),{cell,name,updatedAt:serverTimestamp()});
    collectorAssignments[cell]=name;
    refreshCells();
    saveAssignmentsLocally(collectorAssignments);
    input.dataset.originalName=name;
    button.disabled=input.value.trim()===name;
  } catch(e) {
    console.error(e);
    toast("Không thể lưu Collector. Kiểm tra quyền Firestore.");
    button.disabled=input.value.trim()===input.dataset.originalName;
  }
}
async function saveAssignments() {
  if(!db){toast("Firebase chưa sẵn sàng.");return;}
  const curatorInputs=[...document.querySelectorAll(".curator-name")];
  const $button=$("saveAssignments");
  $button.disabled=true;
  try {
    curatorInputs.forEach(input=>{
      const curatorId=input.dataset.curatorId;
      curatorAssignments[curatorId]=input.value.trim();
    });
    saveCuratorsLocally(curatorAssignments);
    await Promise.all(curatorInputs.map(input=>{
      const curatorId=input.dataset.curatorId;
      const name=input.value.trim();
      return updateDoc(doc(db,"curators",curatorId),{name,updatedAt:serverTimestamp()});
    }));
    renderAdminAssignments();
    $("assignmentHint").textContent="Đã lưu thay đổi Curator.";
    toast("Đã lưu thay đổi Curator.");
  } catch(e) {
    console.error(e);
    $("assignmentHint").textContent="Không thể lưu. Kiểm tra quyền Firestore.";
    toast("Lưu phân công thất bại.");
  } finally {$button.disabled=false;}
}
async function addCollector() {
  if(!db){toast("Firebase chưa sẵn sàng.");return;}
  if(!assignmentsLoaded){toast("Đang tải danh sách Cell. Vui lòng thử lại.");return;}
  const cell=nextCellNumber();
  const name=$("newCollectorName").value.trim();
  if(!name){toast("Nhập tên Collector trước khi thêm.");$("newCollectorName").focus();return;}
  const button=$("addCollector");
  button.disabled=true;
  try {
    await setDoc(doc(db,"assignments",String(cell)),{cell,name,updatedAt:serverTimestamp()});
    $("newCollectorName").value="";
  } catch(e) {
    console.error(e);
    toast("Không thể thêm Collector. Kiểm tra quyền Firestore.");
  } finally {button.disabled=false;}
}
async function addCurator() {
  if(!db){toast("Firebase chưa sẵn sàng.");return;}
  const name=$("newCuratorName").value.trim();
  if(!name){toast("Nhập tên Curator trước khi thêm.");$("newCuratorName").focus();return;}
  if(Object.values(curatorAssignments).some(existing=>existing.trim().toLocaleLowerCase()===name.toLocaleLowerCase())){
    toast("Curator này đã có trong danh sách.");
    return;
  }
  const button=$("addCurator");
  button.disabled=true;
  try {
    await addDoc(collection(db,"curators"),{name,createdAt:serverTimestamp(),updatedAt:serverTimestamp()});
    $("newCuratorName").value="";
  } catch(e) {
    console.error(e);
    toast("Không thể thêm Curator. Kiểm tra quyền Firestore.");
  } finally {button.disabled=false;}
}
async function removeCollector(cell) {
  if(!await showAdminNotice(`Xóa Collector đang được phân công tại Cell ${String(cell).padStart(2,"0")}?`,true))return;
  try {
    await deleteDoc(doc(db,"assignments",String(cell)));
  } catch(e) {
    console.error(e);
    toast("Không thể xóa Collector. Kiểm tra quyền Firestore.");
  }
}
async function removeCurator(id) {
  if(!await showAdminNotice("Xóa Curator này khỏi danh sách?",true))return;
  try {
    await deleteDoc(doc(db,"curators",id));
  } catch(e) {
    console.error(e);
    toast("Không thể xóa Curator. Kiểm tra quyền Firestore.");
  }
}
function subscribeAssignments() {
  if(unsubscribeAssignments)unsubscribeAssignments();
  unsubscribeAssignments=onSnapshot(collection(db,"assignments"),snapshot=>{
    collectorAssignments={};
    snapshot.docs.forEach(d=>{
      const data=d.data();
      if(Number.isSafeInteger(data.cell)&&data.cell>=1)collectorAssignments[data.cell]=data.name||"";
    });
    assignmentsLoaded=true;
    refreshCells();
    saveAssignmentsLocally(collectorAssignments);
    if(selectedCell&&!collectorAssignments[selectedCell]){
      selectedCell=null;
      $("requestPanel").classList.add("hidden");
    }
    if(activeRole==="Collector") {
      renderCollectorCellGrid();
      if(selectedCell) {
        const name=collectorAssignments[selectedCell]||"";
        if(!name){selectedCell=null;$("requestPanel").classList.add("hidden");}
        else chooseCell(selectedCell);
      }
    }
    if(activeRole==="Curator"){
      renderCuratorPersonGrid();
      renderCuratorCellGrid();
    }
    if(activeRole==="Admin")renderAdminAssignments();
  },error=>{
    console.error(error);toast("Không thể đồng bộ phân công Collector.");
  });
}
function subscribeCurators() {
  if(unsubscribeCurators)unsubscribeCurators();
  unsubscribeCurators=onSnapshot(collection(db,"curators"),snapshot=>{
    curatorAssignments={};
    snapshot.docs.forEach(d=>{
      const data=d.data();
      if(typeof data.name==="string"&&data.name.trim())curatorAssignments[d.id]=data.name.trim();
    });
    saveCuratorsLocally(curatorAssignments);
    if(selectedCurator&&!Object.values(curatorAssignments).includes(selectedCurator)){
      selectedCurator=null;
      selectedCell=null;
      $("requestPanel").classList.add("hidden");
    }
    if(activeRole==="Curator"){
      renderCuratorPersonGrid();
      renderCuratorCellGrid();
    }
    if(activeRole==="Admin")renderAdminAssignments();
  },error=>{
    console.error(error);toast("Không thể đồng bộ danh sách Curator.");
  });
}
function formatTime(timestamp) {
  if(!timestamp) return "Vừa gửi";
  const date=timestamp.toDate?timestamp.toDate():new Date(timestamp);
  return date.toLocaleString("vi-VN",{day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"});
}
function renderSenderRecent(items) {
  const own=items.filter(x=>x.sender===activeRole).slice(0,5);
  $("senderRecent").innerHTML=own.length?own.map(x=>{
    const imageCount=Array.isArray(x.images)?x.images.length:0;
    const status=x.confirmedAt
      ? `<span class="sender-status confirmed">✓ Đã xác nhận${x.confirmedBy?` · ${escapeHtml(x.confirmedBy)}`:""}</span>`
      : '<span class="sender-status pending">Chờ xác nhận</span>';
    return `<div class="mini-item ${x.confirmedAt?'confirmed':''}"><span><b>Cell ${String(x.cell).padStart(2,"0")}</b> · ${x.hands.join(", ")}${x.collectorName?` · ${escapeHtml(x.collectorName)}`:""}${x.curatorName?` · ${escapeHtml(x.curatorName)}`:""}${x.note?` · ${escapeHtml(x.note)}`:""}${imageCount?` · ${imageCount} ảnh`: ""}${status}</span><small>${formatTime(x.createdAt)}</small></div>`;
  }).join(""):'<div class="empty-state">Chưa có thông báo nào.</div>';
}
function renderNotifications(items) {
  const pending=items.filter(x=>!x.confirmedAt).length, done=items.length-pending;
  $("pendingCount").textContent=pending; $("doneCount").textContent=done; $("totalCount").textContent=items.length;
  const list=$("notificationList");
  if(!items.length){list.innerHTML='<div class="empty-state">Chưa có yêu cầu nào được gửi.</div>';return;}
  list.innerHTML=items.map(x=>`
    <article class="notification-card ${x.confirmedAt?'done':'pending'}" data-request-id="${escapeHtml(x.id)}">
      <div>
        <div class="notice-top"><span class="notice-role ${x.sender==='Curator'?'curator':''}">${escapeHtml(x.sender||"Không rõ")}</span><span class="notice-cell">Cell ${String(x.cell).padStart(2,"0")}</span></div>
        ${x.collectorName?`<div class="notice-person">Collector: ${escapeHtml(x.collectorName)}</div>`:""}
        ${x.curatorName?`<div class="notice-person">Curator: ${escapeHtml(x.curatorName)}</div>`:""}
        <div class="notice-hands">${(x.hands||[]).map(escapeHtml).join(" + ")}</div>
        ${x.note?`<div class="notice-note"><b>Ghi chú:</b> ${escapeHtml(x.note)}</div>`:""}
        ${Array.isArray(x.images)&&x.images.length?`<div class="notice-images">${x.images.map((image,index)=>`<button class="notice-image-button" type="button" data-image-index="${index}" aria-label="Xem ảnh ${index+1}"><img src="${escapeHtml(image.dataUrl)}" alt="${escapeHtml(image.name||`Ảnh ${index+1}`)}"></button>`).join("")}</div>`:""}
        <div class="notice-time">Gửi lúc ${formatTime(x.createdAt)}${x.confirmedAt?` · Xác nhận lúc ${formatTime(x.confirmedAt)}`:""}</div>
      </div>
      <div class="notice-actions">
        ${x.confirmedAt?'<span class="done-label">✓ Đã xác nhận</span>':`<button class="confirm-button" data-confirm="${x.id}">✓ Xác nhận</button>`}
        <button class="delete-button" data-delete="${x.id}">Xóa</button>
      </div>
    </article>`).join("");
  list.querySelectorAll("[data-confirm]").forEach(button=>button.addEventListener("click",()=>confirmRequest(button.dataset.confirm)));
  list.querySelectorAll("[data-delete]").forEach(button=>button.addEventListener("click",()=>deleteRequest(button.dataset.delete)));
  list.querySelectorAll("[data-image-index]").forEach(button=>{
    button.addEventListener("click",()=>{
      const card=button.closest("[data-request-id]");
      const item=items.find(x=>x.id===card.dataset.requestId);
      if(item&&Array.isArray(item.images))openImagePreview(item.images,Number(button.dataset.imageIndex));
    });
  });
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
async function deleteAllRequests() {
  if(!db){toast("Firebase chưa sẵn sàng.");return;}
  if(!window.confirm("Bạn có chắc muốn xóa TẤT CẢ thông báo? Thao tác này không thể hoàn tác."))return;
  const button=$("deleteAllRequests");
  button.disabled=true;
  try {
    const snapshot=await getDocs(collection(db,"requests"));
    if(snapshot.empty){
      toast("Không có thông báo để xóa.");
      return;
    }
    const batch=writeBatch(db);
    snapshot.docs.forEach(requestDoc=>batch.delete(requestDoc.ref));
    await batch.commit();
    toast(`Đã xóa ${snapshot.size} thông báo.`);
  } catch(e){
    console.error(e);
    toast("Không thể xóa tất cả thông báo. Kiểm tra quyền Firestore.");
  } finally {
    button.disabled=false;
  }
}
async function playAlert() {
  if(!soundEnabled||!audioContext)return;
  if(audioContext.state!=="running") {
    try { await audioContext.resume(); }
    catch(e) { console.warn("Không thể tiếp tục phát âm thanh cảnh báo.",e); return; }
  }
  if(audioContext.state!=="running")return;
  const now=audioContext.currentTime;
  const duration=2.8;
  const hum=audioContext.createOscillator(), humGain=audioContext.createGain();
  hum.type="sawtooth";hum.frequency.value=110;
  humGain.gain.setValueAtTime(0.0001,now);
  humGain.gain.exponentialRampToValueAtTime(0.055,now+0.08);
  humGain.gain.setValueAtTime(0.055,now+duration-0.12);
  humGain.gain.exponentialRampToValueAtTime(0.0001,now+duration);
  hum.connect(humGain);humGain.connect(audioContext.destination);hum.start(now);hum.stop(now+duration);

  const pulses=[880,660,880,880,660,880,880,660,880];
  pulses.forEach((frequency,index)=>{
    const start=now+Math.floor(index/3)*0.92+(index%3)*0.26;
    const osc=audioContext.createOscillator(), gain=audioContext.createGain();
    osc.type="square";osc.frequency.value=frequency;
    gain.gain.setValueAtTime(0.0001,start);
    gain.gain.exponentialRampToValueAtTime(0.22,start+0.015);
    gain.gain.setValueAtTime(0.22,start+0.16);
    gain.gain.exponentialRampToValueAtTime(0.0001,start+0.21);
    osc.connect(gain);gain.connect(audioContext.destination);osc.start(start);osc.stop(start+0.22);
  });
}
async function enableSound() {
  try {
    const AudioCtx=window.AudioContext||window.webkitAudioContext;
    if(!AudioCtx)throw new Error("Trình duyệt không hỗ trợ Web Audio API.");
    if(!audioContext)audioContext=new AudioCtx();
    await audioContext.resume();
    if(audioContext.state!=="running")throw new Error("AudioContext chưa sẵn sàng.");
    soundEnabled=true;
    $("soundStatus").textContent="Âm thanh cảnh báo đã bật";
    $("soundStatus").previousElementSibling.classList.add("enabled");
    $("enableSound").textContent="♫ Đã bật âm thanh";
    try { localStorage.setItem(soundPreferenceKey,"true"); }
    catch(e) { console.error("Không thể đồng bộ trạng thái âm thanh giữa các tab.",e); }
    await playAlert();
  } catch(e){console.error(e);toast("Trình duyệt chưa cho phép phát âm thanh.");}
}
async function restoreSoundPreference() {
  if(activeRole!=="Culi")return;
  try {
    if(localStorage.getItem(soundPreferenceKey)!=="true")return;
    const AudioCtx=window.AudioContext||window.webkitAudioContext;
    if(!AudioCtx)throw new Error("Trình duyệt không hỗ trợ Web Audio API.");
    if(!audioContext)audioContext=new AudioCtx();
    await audioContext.resume();
    if(audioContext.state!=="running") {
      soundEnabled=false;
      $("soundStatus").textContent="Bấm để bật âm thanh trong tab này";
      $("soundStatus").previousElementSibling.classList.remove("enabled");
      $("enableSound").textContent="♫ Bật âm thanh cảnh báo";
      return;
    }
    soundEnabled=true;
    $("soundStatus").textContent="Âm thanh cảnh báo đã bật";
    $("soundStatus").previousElementSibling.classList.add("enabled");
    $("enableSound").textContent="♫ Đã bật âm thanh";
  } catch(e) {
    console.warn("Không thể bật âm thanh tự động trong tab này.",e);
    soundEnabled=false;
    $("soundStatus").textContent="Bấm để bật âm thanh trong tab này";
    $("soundStatus").previousElementSibling.classList.remove("enabled");
  }
}
function updateNotificationStatus() {
  if(!("Notification" in window)) {
    notificationsEnabled=false;
    $("notificationStatus").textContent="Trình duyệt không hỗ trợ thông báo";
    $("enableNotifications").disabled=true;
    $("enableNotifications").textContent="Thông báo không được hỗ trợ";
    return;
  }
  if(Notification.permission==="granted") {
    notificationsEnabled=true;
    $("notificationStatus").textContent="Thông báo trình duyệt đã bật";
    $("notificationStatus").previousElementSibling.classList.add("enabled");
    $("enableNotifications").textContent="✓ Đã bật thông báo";
  } else if(Notification.permission==="denied") {
    notificationsEnabled=false;
    $("notificationStatus").textContent="Thông báo bị chặn trong trình duyệt";
    $("enableNotifications").textContent="Kiểm tra quyền thông báo";
  } else {
    notificationsEnabled=false;
    $("notificationStatus").textContent="Thông báo trình duyệt chưa được bật";
    $("enableNotifications").textContent="🔔 Bật thông báo trình duyệt";
  }
}
async function enableNotifications() {
  if(!("Notification" in window)) {
    toast("Trình duyệt này không hỗ trợ Notification API.");
    return;
  }
  try {
    const permission=await Notification.requestPermission();
    updateNotificationStatus();
    if(permission==="granted") {
      toast("Đã bật thông báo đẩy trên trình duyệt.");
      new Notification("Cell Dispatch",{
        body:"Thông báo trình duyệt đã sẵn sàng.",
        tag:"cell-dispatch-ready"
      });
    } else if(permission==="denied") {
      toast("Bạn đã chặn thông báo. Hãy bật lại trong cài đặt trình duyệt.");
    } else {
      toast("Chưa cấp quyền thông báo.");
    }
  } catch(e) {
    console.error(e);
    toast("Không thể bật thông báo trình duyệt.");
  }
}
function showBrowserNotification(item) {
  if(!notificationsEnabled||Notification.permission!=="granted"||activeRole!=="Culi")return;
  const collector=item.collectorName?` · Collector: ${item.collectorName}`:"";
  const curator=item.curatorName?` · Curator: ${item.curatorName}`:"";
  const note=item.note?` · Ghi chú: ${item.note}`:"";
  const imageCount=Array.isArray(item.images)&&item.images.length?` · ${item.images.length} ảnh`:"";
  const hands=(item.hands||[]).join(" + ");
  const notification=new Notification(`Yêu cầu mới - Cell ${String(item.cell).padStart(2,"0")}`,{
    body:`${hands}${collector}${curator}${note}${imageCount}`,
    tag:`request-${item.id}`,
    requireInteraction:true
  });
  notification.onclick=()=>{window.focus();notification.close();};
}
function resetCuratorDetails() {
  if($("curatorNote"))$("curatorNote").value="";
  if($("curatorImages"))$("curatorImages").value="";
  curatorImages=[];
  renderImagePreview();
}
function renderImagePreview() {
  const preview=$("imagePreview");
  const count=$("imageCount");
  if(!preview||!count)return;
  count.textContent=`${curatorImages.length}/5`;
  preview.innerHTML=curatorImages.map((image,index)=>`
    <div class="image-preview-item">
      <img src="${escapeHtml(image.dataUrl)}" alt="${escapeHtml(image.name||`Ảnh ${index+1}`)}">
      <button type="button" data-remove-image="${index}" aria-label="Xóa ảnh ${index+1}">×</button>
    </div>`).join("");
  preview.querySelectorAll("[data-remove-image]").forEach(button=>{
    button.addEventListener("click",()=>{
      curatorImages.splice(Number(button.dataset.removeImage),1);
      renderImagePreview();
    });
  });
}
function compressImage(file) {
  return new Promise((resolve,reject)=>{
    if(!file.type.startsWith("image/")){reject(new Error("Tệp không phải hình ảnh."));return;}
    const reader=new FileReader();
    reader.onerror=()=>reject(new Error("Không thể đọc hình ảnh."));
    reader.onload=()=>{
      const image=new Image();
      image.onerror=()=>reject(new Error("Không thể xử lý hình ảnh."));
      image.onload=()=>{
        const maxSize=900;
        const scale=Math.min(1,maxSize/Math.max(image.width,image.height));
        const canvas=document.createElement("canvas");
        canvas.width=Math.max(1,Math.round(image.width*scale));
        canvas.height=Math.max(1,Math.round(image.height*scale));
        const context=canvas.getContext("2d");
        context.drawImage(image,0,0,canvas.width,canvas.height);
        resolve({name:file.name,dataUrl:canvas.toDataURL("image/jpeg",0.72)});
      };
      image.src=reader.result;
    };
    reader.readAsDataURL(file);
  });
}
async function handleCuratorImages(event) {
  const files=[...event.target.files];
  if(!files.length)return;
  const available=5-curatorImages.length;
  if(available<=0){
    toast("Chỉ được đính kèm tối đa 5 ảnh.");
    event.target.value="";
    return;
  }
  const selected=files.slice(0,available);
  if(files.length>available)toast("Chỉ thêm tối đa 5 ảnh.");
  try {
    const compressed=await Promise.all(selected.map(compressImage));
    curatorImages.push(...compressed);
    renderImagePreview();
  } catch(e){
    console.error(e);
    toast("Một số tệp không phải hình ảnh hợp lệ.");
  } finally {
    event.target.value="";
  }
}
function openImagePreview(images,index=0) {
  const existing=document.querySelector(".image-modal");
  if(existing){if(existing.closeImageModal)existing.closeImageModal();else existing.remove();}
  if(!Array.isArray(images)||!images.length)return;
  let current=Math.max(0,Math.min(index,images.length-1));
  const modal=document.createElement("div");
  modal.className="image-modal";
  modal.innerHTML=`
    <button type="button" class="image-modal-close" aria-label="Đóng">×</button>
    ${images.length>1?'<button type="button" class="image-modal-arrow prev" aria-label="Ảnh trước">‹</button>':""}
    <div class="image-modal-content">
      <img src="${escapeHtml(images[current].dataUrl)}" alt="${escapeHtml(images[current].name||`Hình ảnh ${current+1}`)}">
      ${images.length>1?`<div class="image-modal-counter">${current+1}/${images.length}</div>`:""}
    </div>
    ${images.length>1?'<button type="button" class="image-modal-arrow next" aria-label="Ảnh tiếp theo">›</button>':""}`;
  document.body.appendChild(modal);
  const image=modal.querySelector(".image-modal-content img");
  const counter=modal.querySelector(".image-modal-counter");
  const showImage=(nextIndex)=>{
    current=(nextIndex+images.length)%images.length;
    image.src=images[current].dataUrl;
    image.alt=images[current].name||`Hình ảnh ${current+1}`;
    if(counter)counter.textContent=`${current+1}/${images.length}`;
  };
  const closeModal=()=>{
    document.removeEventListener("keydown",handleKeyboard);
    modal.remove();
  };
  modal.closeImageModal=closeModal;
  const handleKeyboard=(event)=>{
    if(event.key==="ArrowLeft"){event.preventDefault();showImage(current-1);}
    if(event.key==="ArrowRight"){event.preventDefault();showImage(current+1);}
    if(event.key==="Escape")closeModal();
  };
  modal.querySelector(".image-modal-close").addEventListener("click",closeModal);
  modal.querySelector(".prev")?.addEventListener("click",()=>showImage(current-1));
  modal.querySelector(".next")?.addEventListener("click",()=>showImage(current+1));
  modal.addEventListener("click",event=>{if(event.target===modal)closeModal();});
  document.addEventListener("keydown",handleKeyboard);
}
async function sendRequest() {
  const hands=[...document.querySelectorAll('input[name="hand"]:checked')].map(i=>i.value);
  const collectorName=(collectorAssignments[selectedCell]||"").trim();
  const curatorName=activeRole==="Curator"?(selectedCurator||"").trim():null;
  const note=activeRole==="Curator"?($("curatorNote").value.trim()||null):null;
  const images=activeRole==="Curator"?curatorImages.map(image=>({...image})):[];
  if(!selectedCell||!collectorName||!hands.length)return;
  if(activeRole==="Curator"&&!curatorName)return;
  $("sendRequest").disabled=true;
  try {
    await addDoc(collection(db,"requests"),{sender:activeRole,cell:selectedCell,hands,collectorName,curatorName,note,images,createdAt:serverTimestamp(),confirmedAt:null,confirmedBy:null,senderUid:userId});
    toast(`Đã gửi yêu cầu Cell ${String(selectedCell).padStart(2,"0")}.`);
    document.querySelectorAll('input[name="hand"]').forEach(i=>i.checked=false);
    if(activeRole==="Curator") {
      resetCuratorDetails();
      selectedCell=null;
      document.querySelectorAll(".cell-button").forEach(b=>b.classList.remove("selected"));
      $("requestPanel").classList.add("hidden");
    }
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
          if(item.senderUid!==userId||activeRole==="Culi"){
            if(activeRole==="Culi"){
              void playAlert();
              toast(`Yêu cầu mới: Cell ${String(item.cell).padStart(2,"0")}`);
              showBrowserNotification({id:change.doc.id,...item});
            } else {
              void playAlert();
            }
          }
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
  loadLocalAssignments();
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
    subscribeAssignments();
    subscribeCurators();
  } catch(e){console.error(e);$("connectionText").textContent="Chưa kết nối";toast("Kết nối Firebase thất bại. Kiểm tra cấu hình và Anonymous Auth.");}
}
document.querySelectorAll("[data-role]").forEach(b=>b.addEventListener("click",()=>enterRole(b.dataset.role)));
$("adminPasswordForm").addEventListener("submit",submitAdminPassword);
$("adminPassword").addEventListener("input",()=>{
  if($("adminPassword").value==="0000")authenticateProtectedRole();
});
$("closeAdminPassword").addEventListener("click",closeAdminPasswordModal);
$("cancelAdminPassword").addEventListener("click",closeAdminPasswordModal);
$("adminPasswordModal").addEventListener("click",event=>{
  if(event.target==="adminPasswordModal")closeAdminPasswordModal();
});
$("closeAdminNotice").addEventListener("click",()=>closeAdminNotice(false));
$("cancelAdminNotice").addEventListener("click",()=>closeAdminNotice(false));
$("confirmAdminNotice").addEventListener("click",()=>closeAdminNotice(true));
$("adminNoticeModal").addEventListener("click",event=>{
  if(event.target==="adminNoticeModal")closeAdminNotice(false);
});
document.addEventListener("keydown",event=>{
  if(event.key!=="Escape")return;
  if(!$("adminNoticeModal").classList.contains("hidden"))closeAdminNotice(false);
  else if(!$("adminPasswordModal").classList.contains("hidden"))closeAdminPasswordModal();
});
$("backHome").addEventListener("click",()=>{activeRole=null;showScreen(homeScreen);});
$("backHomeCuli").addEventListener("click",()=>{activeRole=null;showScreen(homeScreen);});
$("backHomeAdmin").addEventListener("click",()=>{activeRole=null;showScreen(homeScreen);});
$("homeButton").addEventListener("click",e=>{e.preventDefault();activeRole=null;showScreen(homeScreen);});
document.querySelectorAll('input[name="hand"]').forEach(i=>i.addEventListener("change",updateSendButton));
$("sendRequest").addEventListener("click",sendRequest);
$("curatorImages").addEventListener("change",handleCuratorImages);
$("addCollector").addEventListener("click",addCollector);
$("addCurator").addEventListener("click",addCurator);
$("newCollectorName").addEventListener("keydown",event=>{if(event.key==="Enter"){event.preventDefault();addCollector();}});
$("newCuratorName").addEventListener("keydown",event=>{if(event.key==="Enter"){event.preventDefault();addCurator();}});
$("saveAssignments").addEventListener("click",saveAssignments);
$("enableSound").addEventListener("click",enableSound);
$("enableNotifications").addEventListener("click",enableNotifications);
$("deleteAllRequests").addEventListener("click",deleteAllRequests);
window.addEventListener("storage",event=>{
  if(event.key===soundPreferenceKey&&event.newValue==="true")void restoreSoundPreference();
});
document.addEventListener("visibilitychange",()=>{if(!document.hidden)void restoreSoundPreference();});
updateNotificationStatus();
init();