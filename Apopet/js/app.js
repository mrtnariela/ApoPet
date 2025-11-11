// js/app.js
// PetVerse demo frontend (vanilla JS).
// Funcionalidades principales: usuarios, mascotas, posts, QR, mapa con lugares en Chile.
// NOTA: Este es un demo en front. Reemplazar almacenamiento por backend en producción.

// ---------- Helpers ----------
const $ = (sel, parent=document) => parent.querySelector(sel);
const $$ = (sel, parent=document) => Array.from(parent.querySelectorAll(sel));
const uid = (pre='id') => pre + '-' + Math.random().toString(36).slice(2,9);

// ---------- Storage helpers ----------
const DB = {
  usersKey: 'pv_users',
  petsKey: 'pv_pets',
  postsKey: 'pv_posts',
  placesKey: 'pv_places',
  currentUserKey: 'pv_current_user',
  load(key){
    const raw = localStorage.getItem(key);
    try { return raw ? JSON.parse(raw) : []; }
    catch(e){ return []; }
  },
  save(key, value){ localStorage.setItem(key, JSON.stringify(value)); },
  getUsers(){ return this.load(this.usersKey); },
  saveUsers(u){ this.save(this.usersKey, u); },
  getPets(){ return this.load(this.petsKey); },
  savePets(p){ this.save(this.petsKey, p); },
  getPosts(){ return this.load(this.postsKey); },
  savePosts(p){ this.save(this.postsKey, p); },
  getPlaces(){ return this.load(this.placesKey); },
  savePlaces(p){ this.save(this.placesKey, p); },
  getCurrentUser(){ return JSON.parse(localStorage.getItem(this.currentUserKey) || 'null'); },
  setCurrentUser(u){ localStorage.setItem(this.currentUserKey, JSON.stringify(u)); }
};

// Init seed sample data if empty
(function seed(){
  if(DB.getUsers().length === 0){
    const demoUser = { id: uid('user'), name: 'Demo Usuario', email: 'demo@petverse', avatar: '', role: 'user', contacts:{ phone: '+56 9 1234 5678' }, privacy:{ showPhone: true } };
    DB.saveUsers([demoUser]);
    DB.setCurrentUser(demoUser);
  }
  if(DB.getPets().length === 0){
    const u = DB.getUsers()[0];
    const pet = { id: uid('pet'), ownerId: u.id, name: 'Luna', species:'Perro', breed:'Retriever', age:'3 años', photos:[], bio:'Aventurera y muy cariñosa', status:'ok', chipId:'CHIP123' , qrUrl:''};
    DB.savePets([pet]);
  }
  if(DB.getPosts().length === 0){
    const p = { id: uid('post'), authorId: DB.getPets()[0].id, text:'¡Llegamos al parque!', media:null, ts: Date.now(), reactions:0, comments:[] };
    DB.savePosts([p]);
  }
})();

// ---------- UI wiring ----------
document.addEventListener('DOMContentLoaded', init);

function init(){
  renderSessionBox();
  renderPostPetSelect();
  renderPosts();
  setupHandlers();
  loadPlacesJSON(); // loads sample_places_chile.json
}

// ---------- Session (login/register simple demo) ----------
function renderSessionBox(){
  const box = $('#sessionBox');
  const current = DB.getCurrentUser();
  if(current){
    box.innerHTML = `
      <div class="small">Conectado como</div>
      <div style="display:flex;gap:8px;align-items:center">
        <div class="avatar">${current.avatar ? `<img src="${current.avatar}" alt="${current.name}">` : '👤'}</div>
        <div>
          <div><strong>${current.name}</strong></div>
          <div class="small">${current.email}</div>
          <button id="btnLogout" class="small">Cerrar sesión</button>
          <button id="btnEditProfile" class="small">Mi perfil</button>
        </div>
      </div>
    `;
    $('#btnLogout').onclick = () => { DB.setCurrentUser(null); renderSessionBox(); renderPosts(); renderPostPetSelect(); };
    $('#btnEditProfile').onclick = openProfileModal;
  } else {
    box.innerHTML = `
      <div>
        <input id="regName" placeholder="Nombre" />
        <input id="regEmail" placeholder="Email" />
        <button id="btnRegister">Crear cuenta</button>
        <small>O ingresa con el usuario demo</small>
      </div>
    `;
    $('#btnRegister').onclick = () => {
      const name = $('#regName').value.trim()||'Usuario';
      const email = $('#regEmail').value.trim()||(`user${Math.floor(Math.random()*999)}@demo`);
      const u = { id: uid('user'), name, email, avatar:'', role:'user', contacts:{phone:''}, privacy:{showPhone:false} };
      const users = DB.getUsers(); users.push(u); DB.saveUsers(users); DB.setCurrentUser(u);
      renderSessionBox(); renderPostPetSelect(); renderPosts();
    };
  }
}

// ---------- Profile modal ----------
function openProfileModal(){
  const user = DB.getCurrentUser();
  if(!user) return alert('Debes iniciar sesión primero.');
  showModal(`
    <h3>Mi perfil</h3>
    <div style="display:grid;gap:8px">
      <input id="editName" value="${user.name}" />
      <input id="editPhone" value="${user.contacts.phone||''}" placeholder="Teléfono (opcional)" />
      <label><input type="checkbox" id="editShowPhone" ${user.privacy.showPhone ? 'checked':''}/> Mostrar teléfono en QR público</label>
      <div style="display:flex;gap:8px;justify-content:flex-end">
        <button id="saveProfile">Guardar</button>
      </div>
    </div>
  `);
  $('#saveProfile').onclick = () => {
    user.name = $('#editName').value;
    user.contacts.phone = $('#editPhone').value;
    user.privacy.showPhone = $('#editShowPhone').checked;
    const users = DB.getUsers().map(u => u.id === user.id ? user : u);
    DB.saveUsers(users); DB.setCurrentUser(user); closeModal(); renderSessionBox();
  };
}

// ---------- Posts UI ----------
function setupHandlers(){
  $('#publishPost').onclick = publishPost;
  $('#btnNewPost').onclick = () => { window.scrollTo({top:0,behavior:'smooth'}); $('#newPostText').focus(); };
  $('#btnProfile').onclick = openProfileModal;
  $('#btnMap').onclick = () => { $('#mapContainer').classList.toggle('hidden'); setTimeout(() => map && map.invalidateSize(), 300); };
  $('#filterFeed').onchange = renderPosts;

  // quick links:
  $('#linkLost').onclick = (e)=>{ e.preventDefault(); $('#filterFeed').value='lost'; renderPosts(); };
  $('#linkFound').onclick = (e)=>{ e.preventDefault(); showFoundList(); };
  $('#linkCommunity').onclick = (e)=>{ e.preventDefault(); alert('Sección Comunidad (demo)'); };
}

function renderPostPetSelect(){
  const sel = $('#postPetSelect');
  const pets = DB.getPets().filter(p => p.ownerId === (DB.getCurrentUser() && DB.getCurrentUser().id));
  sel.innerHTML = `<option value="">Como usuario</option>` + pets.map(p => `<option value="${p.id}">${p.name} (${p.species})</option>`).join('');
}

// Create post (local simulation)
function publishPost(){
  const text = $('#newPostText').value.trim();
  const file = $('#postMedia').files[0];
  const asPet = $('#postPetSelect').value || null;
  if(!text && !file) return alert('Agrega texto o una imagen/video.');
  if(file){
    const reader = new FileReader();
    reader.onload = (ev) => {
      const mediaData = ev.target.result;
      savePost(text, mediaData, asPet);
    };
    reader.readAsDataURL(file);
  } else {
    savePost(text, null, asPet);
  }
}

function savePost(text, mediaData, asPet){
  const posts = DB.getPosts();
  const newPost = { id: uid('post'), authorId: asPet || (DB.getCurrentUser() && DB.getCurrentUser().id), text, media: mediaData, ts: Date.now(), reactions:0, comments:[] };
  posts.unshift(newPost);
  DB.savePosts(posts);
  $('#newPostText').value=''; $('#postMedia').value='';
  renderPosts();
}

function renderPosts(){
  const container = $('#postsContainer');
  container.innerHTML = '';
  const filter = $('#filterFeed').value;
  let posts = DB.getPosts();
  // filter by feed selection
  if(filter === 'pets') posts = posts.filter(p => p.authorId && DB.getPets().find(x=>x.id===p.authorId));
  if(filter === 'myPets' && DB.getCurrentUser()) posts = posts.filter(p => DB.getPets().some(pet => pet.id === p.authorId && pet.ownerId === DB.getCurrentUser().id));
  if(filter === 'lost') posts = posts.filter(p => DB.getPets().some(pet => pet.id === p.authorId && pet.status === 'lost'));
  posts.forEach(p => {
    const isPet = DB.getPets().find(x => x.id === p.authorId);
    const authorName = isPet ? `${isPet.name} (mascota)` : (DB.getUsers().find(u=>u.id===p.authorId)?.name || 'Usuario');
    const avatarHtml = isPet ? `<div class="avatar">🐶</div>` : `<div class="avatar">👤</div>`;
    const mediaHtml = p.media ? `<div class="post-media">${p.media.startsWith('data:video') ? `<video controls src="${p.media}" style="max-width:100%;border-radius:8px"></video>` : `<img src="${p.media}" alt="media">`}</div>` : '';
    const card = document.createElement('div');
    card.className='post-card';
    card.innerHTML = `
      <div class="post-meta">
        ${avatarHtml}
        <div>
          <div><strong>${authorName}</strong> <span class="small">· ${new Date(p.ts).toLocaleString()}</span></div>
          <div class="small">${isPet ? isPet.species + ' · ' + isPet.breed : ''}</div>
        </div>
      </div>
      <div class="post-body">${escapeHtml(p.text || '')}</div>
      ${mediaHtml}
      <div class="reactions">
        <button class="btnReact" data-id="${p.id}">❤️ ${p.reactions}</button>
        <button class="btnComment" data-id="${p.id}">💬 ${p.comments.length}</button>
        ${isPet ? `<button class="btnQR" data-id="${isPet.id}">🔎 Ver perfil / QR</button>` : ''}
      </div>
    `;
    container.appendChild(card);
  });

  // attach handlers
  $$('.btnReact').forEach(b => b.onclick = (e)=>{ const id=e.target.dataset.id; reactToPost(id); });
  $$('.btnComment').forEach(b => b.onclick = (e)=>{ openCommentsModal(e.target.dataset.id); });
  $$('.btnQR').forEach(b => b.onclick = (e)=>{ openPetModal(e.target.dataset.id); });
}

function reactToPost(id){
  const posts = DB.getPosts();
  const p = posts.find(x=>x.id===id); if(!p) return;
  p.reactions = (p.reactions || 0) + 1;
  DB.savePosts(posts); renderPosts();
}

function openCommentsModal(postId){
  const posts = DB.getPosts();
  const p = posts.find(x=>x.id===postId);
  if(!p) return;
  showModal(`
    <h3>Comentarios</h3>
    <div id="commentsList">${p.comments.map(c=>`<div class="post-card"><div class="small"><strong>${c.author}</strong> · ${new Date(c.date).toLocaleString()}</div><div>${escapeHtml(c.text)}</div></div>`).join('')}</div>
    <textarea id="newCommentText" placeholder="Escribe un comentario"></textarea>
    <div style="display:flex;justify-content:flex-end"><button id="btnAddComment">Enviar</button></div>
  `);
  $('#btnAddComment').onclick = () => {
    const t = $('#newCommentText').value.trim();
    if(!t) return;
    p.comments.push({ author: DB.getCurrentUser()?.name || 'Anon', text: t, date: Date.now() });
    DB.savePosts(posts); closeModal(); renderPosts();
  };
}

// ---------- Pet profile modal + QR ----------
function openPetModal(petId){
  const pet = DB.getPets().find(p=>p.id===petId);
  if(!pet) return alert('Mascota no encontrada.');
  const owner = DB.getUsers().find(u=>u.id===pet.ownerId);
  showModal(`<div class="dialog" style="max-width:640px">
    <div style="display:flex;gap:12px;align-items:center">
      <div style="font-size:60px">🐾</div>
      <div>
        <h2>${pet.name} <span class="small">(${pet.species})</span></h2>
        <div class="small">${pet.breed} · ${pet.age}</div>
      </div>
      <div style="margin-left:auto">
        ${pet.status==='lost' ? `<div style="background:var(--danger);color:white;padding:6px;border-radius:8px">EXTRAVIADA</div>` : ''}
      </div>
    </div>
    <p>${escapeHtml(pet.bio||'')}</p>

    <div style="display:flex;gap:12px">
      <div id="qrHolder"></div>
      <div>
        <div><strong>Dueño:</strong> ${owner ? owner.name : 'Desconocido'}</div>
        <div class="small">Contacto: ${owner && owner.privacy && owner.privacy.showPhone ? owner.contacts.phone : '<em>oculto</em>'}</div>
        <div style="margin-top:12px">
          <button id="btnToggleLost" class="${pet.status==='lost' ? 'button-danger' : ''}">${pet.status==='lost' ? 'Marcar como Encontrada' : 'Marcar como Extraviada'}</button>
        </div>
      </div>
    </div>

    <div style="display:flex;justify-content:flex-end;margin-top:12px">
      <button id="closeModal">Cerrar</button>
    </div>
  </div>`);

  // generate QR: url points to /pet/{id} (for demo, use location origin + hash)
  const profileUrl = `${location.origin}${location.pathname}#pet/${pet.id}`;
  const qrHolder = document.getElementById('qrHolder');
  qrHolder.innerHTML = `<canvas id="qrCanvas"></canvas><div class="small">Escanea para ver perfil</div><button id="downloadQR">Descargar QR</button>`;
  const qr = new QRious({ element: document.getElementById('qrCanvas'), value: profileUrl, size: 160 });
  $('#downloadQR').onclick = () => {
    const a = document.createElement('a');
    a.href = document.getElementById('qrCanvas').toDataURL('image/png');
    a.download = `${pet.name}_qr.png`;
    a.click();
  };

  // lost/found toggle
  $('#btnToggleLost').onclick = () => {
    pet.status = pet.status === 'lost' ? 'ok' : 'lost';
    const pets = DB.getPets().map(p=>p.id===pet.id?pet:p);
    DB.savePets(pets);
    closeModal();
    renderPosts();
    alert('Estado actualizado.');
  };

  $('#closeModal').onclick = closeModal;
}

// ---------- Modal util ----------
function showModal(html){
  const m = $('#modal');
  m.innerHTML = `<div class="dialog">${html}</div>`;
  m.classList.remove('hidden');
  m.onclick = (e)=>{ if(e.target === m) closeModal(); };
}
function closeModal(){ $('#modal').classList.add('hidden'); $('#modal').innerHTML = ''; }

// ---------- Map + Places ----------
let map = null;
function loadPlacesJSON(){
  // Try to load sample_places_chile.json via fetch
  fetch('data/sample_places_chile.json').then(r=>r.json()).then(data=>{
    DB.savePlaces(data);
    initMap();
  }).catch(e=>{
    // if fail, use default from DB (maybe empty)
    console.warn('No se pudo cargar sample_places_chile.json localmente', e);
    if(DB.getPlaces().length===0) DB.savePlaces([]);
    initMap();
  });
}

function initMap(){
  const container = document.getElementById('map');
  if(!container) return;
  map = L.map(container).setView([-33.45, -70.66], 6);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution:'© OpenStreetMap contributors'
  }).addTo(map);

  renderPlaces();
}

function renderPlaces(){
  const places = DB.getPlaces();
  const list = $('#placesList');
  list.innerHTML = '';
  places.forEach(place => {
    const marker = L.marker([place.lat, place.lng]).addTo(map);
    marker.bindPopup(`<strong>${place.name}</strong><div>${place.address}</div><div>Comuna: ${place.comuna}</div><div class="small">Promedio: ${avgRating(place)}</div><div><button onclick="window.opener && window.opener.alert('Feature demo')">Ver</button></div>`);
    const node = document.createElement('div');
    node.className='place';
    node.innerHTML = `<strong>${place.name}</strong> <div class="small">${place.type} · ${place.comuna}</div><div class="small">${place.address}</div>
      <div style="margin-top:8px">
        <label>Califica: <select data-id="${place.id}" class="rateSelect"><option value="">--</option><option>1</option><option>2</option><option>3</option><option>4</option><option>5</option></select></label>
        <button class="btnAddReview" data-id="${place.id}">Comentar</button>
      </div>
    `;
    list.appendChild(node);
  });

  // attach review handlers
  $$('.btnAddReview').forEach(b => b.onclick = (e)=> {
    const id = e.target.dataset.id;
    const text = prompt('Comentario (demo):');
    const ratingEl = document.querySelector(`select[data-id="${id}"]`);
    const rating = Number(ratingEl?.value) || 5;
    if(!text) return alert('Comentario vacío.');
    const places = DB.getPlaces();
    const p = places.find(x=>x.id===id);
    p.reviews = p.reviews || [];
    p.reviews.push({ userId: DB.getCurrentUser()?.id || 'anon', rating, comment: text, date: Date.now() });
    DB.savePlaces(places);
    renderPlaces();
  });
}

function avgRating(place){ if(!place.reviews || place.reviews.length===0) return 'Sin calificaciones'; const avg = place.reviews.reduce((s,r)=>s+r.rating,0)/place.reviews.length; return `${avg.toFixed(1)} / 5 (${place.reviews.length})`; }

// ---------- Hash routing to open pet profile by QR (hash like #pet/{id}) ----------
window.addEventListener('hashchange', handleHash);
function handleHash(){
  const h = location.hash.replace('#','');
  if(h.startsWith('pet/')){
    const id = h.split('/')[1];
    openPetModal(id);
  }
}
handleHash(); // check on load

// ---------- Utility functions ----------
function escapeHtml(str=''){ return (str+'').replace(/[&<>"']/g, s => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[s])); }

// ---------- Show found list (simple) ----------
function showFoundList(){
  const found = DB.getPets().filter(p=>p.status==='ok' || p.status==='found');
  showModal(`<h3>Mascotas encontradas (demo)</h3><div>${found.map(p=>`<div class="post-card"><strong>${p.name}</strong> · ${p.species} · ${p.breed}</div>`).join('')}</div><div style="display:flex;justify-content:flex-end"><button id="closeModal2">Cerrar</button></div>`);
  $('#closeModal2').onclick = closeModal;
}
