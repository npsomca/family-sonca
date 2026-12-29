// app.js
let currentUser = null;
let currentProfile = null;
let allMemories = [];
let activeCategory = 'all';
let activeYear = 'all';
let activeMemoryId = null;
let editingMemoryId = null;

// Lightbox state
let lightboxImages = [];
let lightboxIndex = 0;

const CATEGORY_LABELS = {
  all: 'Tất cả kỷ niệm',
  trip: '✈️ Hành trình đi chơi',
  dining: '🍜 Ăn uống & Cuối tuần',
  kids_milestone: '🌱 Lớn lên cùng con',
  letter: '💌 Hộp thư thời gian',
  other: '📌 Khác'
};

// Elements
const authScreen = document.getElementById('auth-screen');
const appScreen = document.getElementById('app-screen');
const loginForm = document.getElementById('login-form');
const authError = document.getElementById('auth-error');
const userGreeting = document.getElementById('user-greeting');
const memoriesContainer = document.getElementById('memories-container');
const emptyState = document.getElementById('empty-state');
const pageTitle = document.getElementById('page-title');
const memoryCount = document.getElementById('memory-count');
const yearFilter = document.getElementById('year-filter');
const otdBanner = document.getElementById('on-this-day');

const btnOpenCreate = document.getElementById('btn-open-create');
const btnOpenCreateMobile = document.getElementById('btn-open-create-mobile');
const btnLogout = document.getElementById('btn-logout');

const detailModal = document.getElementById('detail-modal');
const createModal = document.getElementById('create-modal');
const createModalTitle = document.getElementById('create-modal-title');
const btnSubmitMemory = document.getElementById('btn-submit-memory');

const lightbox = document.getElementById('lightbox');
const lightboxImg = document.getElementById('lightbox-img');
const lightboxCounter = document.getElementById('lightbox-counter');
const lightboxPrev = document.getElementById('lightbox-prev');
const lightboxNext = document.getElementById('lightbox-next');

function toggleBodyScroll(lock) {
  document.body.classList.toggle('modal-open', lock);
}

// Khởi chạy kiểm tra phiên đăng nhập
async function init() {
  const { data: { session } } = await supabaseClient.auth.getSession();
  if (session) {
    await enterApp(session.user);
  } else {
    showAuth();
  }

  supabaseClient.auth.onAuthStateChange(async (_event, session) => {
    if (session) {
      await enterApp(session.user);
    } else {
      showAuth();
    }
  });
}

function showAuth() {
  authScreen.classList.remove('hidden');
  appScreen.classList.add('hidden');
}

async function enterApp(user) {
  currentUser = user;
  const { data: profile, error } = await supabaseClient
    .from('fam_members')
    .select('*')
    .eq('id', user.id)
    .maybeSingle();

  if (error || !profile) {
    await supabaseClient.auth.signOut();
    authError.textContent = 'Tài khoản này không có quyền truy cập trang gia đình.';
    authError.classList.remove('hidden');
    showAuth();
    return;
  }

  currentProfile = profile;
  userGreeting.textContent = `${currentProfile.display_name} (${currentProfile.role === 'admin' ? 'Admin' : 'Thành viên'})`;

  if (currentProfile.role === 'admin') {
    btnOpenCreate.classList.remove('hidden');
    btnOpenCreateMobile.classList.remove('hidden');
  } else {
    btnOpenCreate.classList.add('hidden');
    btnOpenCreateMobile.classList.add('hidden');
  }

  authScreen.classList.add('hidden');
  appScreen.classList.remove('hidden');
  await loadMemories();
}

// Đăng nhập & Đăng xuất
loginForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  authError.classList.add('hidden');
  const email = document.getElementById('login-email').value.trim();
  const password = document.getElementById('login-password').value;

  const { error } = await supabaseClient.auth.signInWithPassword({ email, password });
  if (error) {
    authError.textContent = 'Email hoặc mật khẩu chưa đúng.';
    authError.classList.remove('hidden');
  }
});

btnLogout.addEventListener('click', async () => {
  await supabaseClient.auth.signOut();
});

// Tải dữ liệu từ 4 bảng
async function loadMemories() {
  const { data, error } = await supabaseClient
    .from('fam_memories')
    .select(`
      *,
      fam_members(display_name),
      fam_media(id, file_url, media_type, caption, sort_order),
      fam_comments(count)
    `)
    .order('event_date', { ascending: false });

  if (error) {
    console.error('Lỗi tải kỷ niệm:', error);
    return;
  }

  allMemories = data || [];
  populateYearFilter();
  renderOnThisDay();
  renderMemories();
}

function populateYearFilter() {
  const currentVal = yearFilter.value;
  const years = [...new Set(allMemories.map(m => m.event_date?.slice(0, 4)).filter(Boolean))];
  yearFilter.innerHTML = '<option value="all">Tất cả các năm</option>' +
    years.map(y => `<option value="${y}">Năm ${y}</option>`).join('');
  if (years.includes(currentVal)) yearFilter.value = currentVal;
}

function renderOnThisDay() {
  const today = new Date();
  const mmdd = `${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  const matches = allMemories.filter(m =>
    m.event_date && m.event_date.slice(5, 10) === mmdd && m.event_date.slice(0, 4) !== String(today.getFullYear())
  );

  if (matches.length > 0) {
    otdBanner.innerHTML = `✨ <strong>Ngày này năm xưa:</strong> ${matches.map(m => `“${escapeHtml(m.title)}” (${m.event_date.slice(0, 4)})`).join(', ')}`;
    otdBanner.classList.remove('hidden');
  } else {
    otdBanner.classList.add('hidden');
  }
}

function renderMemories() {
  const filtered = allMemories.filter(m => {
    const matchCat = activeCategory === 'all' || m.category === activeCategory;
    const matchYear = activeYear === 'all' || (m.event_date && m.event_date.startsWith(activeYear));
    return matchCat && matchYear;
  });

  pageTitle.textContent = CATEGORY_LABELS[activeCategory] || 'Kỷ niệm';
  memoryCount.textContent = `${filtered.length} kỷ niệm`;

  if (filtered.length === 0) {
    memoriesContainer.innerHTML = '';
    emptyState.classList.remove('hidden');
    return;
  }

  emptyState.classList.add('hidden');
  memoriesContainer.innerHTML = filtered.map(m => {
    const mediaList = (m.fam_media || []).sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
    const coverMedia = mediaList.find(med => med.media_type === 'image');
    const commentTotal = m.fam_comments?.[0]?.count || 0;
    const isFutureLocked = m.is_locked && m.unlock_date && m.unlock_date > new Date().toISOString().slice(0, 10);

    return `
      <article class="memory-card" onclick="openMemoryDetail('${m.id}')">
        ${coverMedia
          ? `<img src="${escapeHtml(coverMedia.file_url)}" alt="" class="card-cover" loading="lazy" />`
          : `<div class="card-cover">${getCategoryIcon(m.category)}</div>`}
        <div class="card-body">
          <div class="card-meta">
            <span class="badge ${isFutureLocked ? 'badge-lock' : ''}">
              ${isFutureLocked ? `🔒 Mở ngày ${formatDate(m.unlock_date)}` : (CATEGORY_LABELS[m.category] || 'Kỷ niệm')}
            </span>
            <span>${formatDate(m.event_date)}</span>
          </div>
          <h3 class="card-title">${escapeHtml(m.title)}</h3>
          <p class="card-excerpt">${escapeHtml(m.content || '')}</p>
          <div class="card-footer">
            <span>${m.location ? '📍 ' + escapeHtml(m.location) : ''}</span>
            <span>🖼️ ${mediaList.length} • 💬 ${commentTotal}</span>
          </div>
        </div>
      </article>
    `;
  }).join('');
}

// Xem chi tiết kỷ niệm + Phóng to/Tải ảnh + Sửa/Thêm ảnh (Admin)
async function openMemoryDetail(memoryId) {
  const m = allMemories.find(item => item.id === memoryId);
  if (!m) return;
  activeMemoryId = memoryId;

  const isAdmin = currentProfile?.role === 'admin';
  const mediaList = (m.fam_media || []).sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
  lightboxImages = mediaList.filter(med => med.media_type === 'image').map(med => med.file_url);

  let imgCounter = 0;
  const mediaHtml = mediaList.map(med => {
    const deleteBtn = isAdmin
      ? `<button class="btn-media-chip btn-del-media" onclick="event.stopPropagation(); deleteMedia('${med.id}', '${encodeURIComponent(med.file_url)}')">🗑️ Xóa</button>`
      : '';
    if (med.media_type === 'youtube_embed') {
      return `<div class="detail-media"><div class="media-actions-overlay">${deleteBtn}</div><iframe height="300" src="${escapeHtml(med.file_url)}" frameborder="0" allowfullscreen></iframe></div>`;
    }
    const idx = imgCounter++;
    const downloadBtn = `<button class="btn-media-chip" onclick="event.stopPropagation(); downloadImage('${encodeURIComponent(med.file_url)}')">⬇️</button>`;
    return `
      <div class="detail-media">
        <div class="media-actions-overlay">${downloadBtn}${deleteBtn}</div>
        <img src="${escapeHtml(med.file_url)}" alt="" onclick="openLightbox(${idx})" loading="lazy" />
      </div>
    `;
  }).join('');

  const adminBar = isAdmin
    ? `
      <div class="admin-actions-bar">
        <button class="btn btn-ghost btn-sm" onclick="openEditMemory('${m.id}')">✏️ Sửa bài / Thêm ảnh</button>
        <label class="btn btn-ghost btn-sm" style="cursor:pointer;">
          ➕ Thêm ảnh nhanh
          <input type="file" accept="image/*" multiple hidden onchange="quickAddImages(event, '${m.id}')" />
        </label>
        <button class="btn btn-danger-ghost btn-sm" onclick="deleteMemory('${m.id}')">🗑️ Xóa bài</button>
      </div>
    `
    : '';

  document.getElementById('detail-body').innerHTML = `
    <div class="detail-header-row">
      <span class="badge">${CATEGORY_LABELS[m.category] || 'Kỷ niệm'}</span>
    </div>
    <h2>${escapeHtml(m.title)}</h2>
    <p class="muted" style="margin-top:4px;">📅 ${formatDate(m.event_date)} ${m.location ? ' • 📍 ' + escapeHtml(m.location) : ''} • Bởi ${escapeHtml(m.fam_members?.display_name || 'Thành viên')}</p>
    ${adminBar}
    ${mediaHtml}
    <div class="detail-content">${escapeHtml(m.content || '')}</div>
  `;

  detailModal.classList.remove('hidden');
  toggleBodyScroll(true);
  await loadComments(memoryId);
}

// Lightbox xem ảnh toàn màn hình
function openLightbox(index) {
  if (!lightboxImages.length) return;
  lightboxIndex = index;
  updateLightboxView();
  lightbox.classList.remove('hidden');
}

function updateLightboxView() {
  lightboxImg.src = lightboxImages[lightboxIndex];
  lightboxCounter.textContent = `${lightboxIndex + 1} / ${lightboxImages.length}`;
  const showNav = lightboxImages.length > 1;
  lightboxPrev.classList.toggle('hidden', !showNav);
  lightboxNext.classList.toggle('hidden', !showNav);
}

document.getElementById('lightbox-close').addEventListener('click', () => lightbox.classList.add('hidden'));
document.getElementById('lightbox-close-bg').addEventListener('click', () => lightbox.classList.add('hidden'));
lightboxPrev.addEventListener('click', () => {
  lightboxIndex = (lightboxIndex - 1 + lightboxImages.length) % lightboxImages.length;
  updateLightboxView();
});
lightboxNext.addEventListener('click', () => {
  lightboxIndex = (lightboxIndex + 1) % lightboxImages.length;
  updateLightboxView();
});
document.getElementById('lightbox-download').addEventListener('click', () => {
  if (lightboxImages[lightboxIndex]) downloadImage(encodeURIComponent(lightboxImages[lightboxIndex]));
});

// Tải ảnh về máy
async function downloadImage(encodedUrl) {
  const url = decodeURIComponent(encodedUrl);
  try {
    const res = await fetch(url);
    const blob = await res.blob();
    const blobUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = `ky-uc-gia-dinh-${Date.now()}.jpg`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);
  } catch (err) {
    window.open(url, '_blank');
  }
}

// Mở form Sửa bài viết (Admin)
function openEditMemory(memoryId) {
  const m = allMemories.find(item => item.id === memoryId);
  if (!m) return;
  editingMemoryId = memoryId;
  createModalTitle.textContent = 'Sửa kỷ niệm / Thêm ảnh';
  btnSubmitMemory.textContent = 'Cập nhật bài viết';

  document.getElementById('m-title').value = m.title || '';
  document.getElementById('m-category').value = m.category || 'trip';
  document.getElementById('m-date').value = m.event_date || '';
  document.getElementById('m-location').value = m.location || '';
  document.getElementById('m-content').value = m.content || '';
  document.getElementById('m-image-file').value = '';
  document.getElementById('m-media-url').value = '';

  const isLocked = Boolean(m.is_locked);
  document.getElementById('m-is-locked').checked = isLocked;
  document.getElementById('unlock-date-wrap').classList.toggle('hidden', !isLocked);
  document.getElementById('m-unlock-date').value = m.unlock_date || '';

  createModal.classList.remove('hidden');
  toggleBodyScroll(true);
}

// Thêm ảnh nhanh trực tiếp trong trang chi tiết (Admin)
async function quickAddImages(event, memoryId) {
  const files = Array.from(event.target.files || []);
  if (!files.length) return;
  const label = event.target.parentElement;
  const originalText = label.childNodes[0].textContent;

  const existingMemory = allMemories.find(m => m.id === memoryId);
  const startOrder = (existingMemory?.fam_media || []).length;

  label.childNodes[0].textContent = `Đang tải ${files.length} ảnh... `;
  await uploadAndInsertMedia(memoryId, files, startOrder, (done, total) => {
    label.childNodes[0].textContent = `Đang tải ${done}/${total}... `;
  });

  event.target.value = '';
  label.childNodes[0].textContent = originalText;
  await loadMemories();
  openMemoryDetail(memoryId);
}

// Xóa nguyên bài viết (Admin)
async function deleteMemory(memoryId) {
  if (!confirm('Bạn chắc chắn muốn xóa toàn bộ kỷ niệm này?')) return;
  const { error } = await supabaseClient.from('fam_memories').delete().eq('id', memoryId);
  if (error) {
    alert('Không thể xóa bài viết: ' + error.message);
    return;
  }
  detailModal.classList.add('hidden');
  toggleBodyScroll(false);
  await loadMemories();
}

// Xóa 1 tấm ảnh/video khỏi fam_media + tự phân biệt Supabase cũ hay Cloudflare R2 mới
async function deleteMedia(mediaId, encodedUrl) {
  if (!confirm('Bạn chắc chắn muốn xóa tấm ảnh này?')) return;

  const fileUrl = decodeURIComponent(encodedUrl);
  const { error } = await supabaseClient.from('fam_media').delete().eq('id', mediaId);

  if (error) {
    alert('Không thể xóa ảnh: ' + error.message);
    return;
  }

  const marker = '/object/public/fam-media/';
  if (fileUrl.includes(marker)) {
    // Ảnh cũ nằm trên Supabase Storage
    const storagePath = fileUrl.split(marker)[1];
    if (storagePath) {
      await supabaseClient.storage.from('fam-media').remove([storagePath]);
    }
  } else {
    // Ảnh mới nằm trên Cloudflare R2 -> gọi API xóa
    try {
      await fetch('/api/delete-r2', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fileUrl })
      });
    } catch (err) {
      console.error('Lỗi xóa file trên R2:', err);
    }
  }

  await loadMemories();
  openMemoryDetail(activeMemoryId);
}

// Bình luận (kèm Sửa / Xóa)
async function loadComments(memoryId) {
  const { data } = await supabaseClient
    .from('fam_comments')
    .select('*, fam_members(display_name)')
    .eq('memory_id', memoryId)
    .order('created_at', { ascending: true });

  const comments = data || [];
  const isAdmin = currentProfile?.role === 'admin';
  document.getElementById('detail-comment-count').textContent = comments.length;
  document.getElementById('comments-list').innerHTML = comments.length === 0
    ? '<p class="muted">Chưa có bình luận nào. Hãy mở lời nhé!</p>'
    : comments.map(c => {
        const canManage = isAdmin || c.member_id === currentUser.id;
        const actions = canManage
          ? `<span class="comment-actions">
               <button class="btn-link-action" onclick="editComment('${c.id}', '${encodeURIComponent(c.content)}')">Sửa</button>
               <button class="btn-link-action btn-link-danger" onclick="deleteComment('${c.id}')">Xóa</button>
             </span>`
          : '';
        return `
          <div class="comment-item">
            ${actions}
            <span class="comment-author">${escapeHtml(c.fam_members?.display_name || 'Thành viên')}</span>
            <span class="comment-time">${new Date(c.created_at).toLocaleDateString('vi-VN')}</span>
            <p style="margin-top: 4px;">${escapeHtml(c.content)}</p>
          </div>
        `;
      }).join('');
}

async function editComment(commentId, encodedOldContent) {
  const oldContent = decodeURIComponent(encodedOldContent);
  const newContent = prompt('Sửa nội dung bình luận:', oldContent);
  if (newContent === null) return;
  const trimmed = newContent.trim();
  if (!trimmed) return;

  const { error } = await supabaseClient.from('fam_comments').update({ content: trimmed }).eq('id', commentId);
  if (error) {
    alert('Không thể sửa bình luận: ' + error.message);
    return;
  }
  await loadComments(activeMemoryId);
}

async function deleteComment(commentId) {
  if (!confirm('Bạn chắc chắn muốn xóa bình luận này?')) return;
  const { error } = await supabaseClient.from('fam_comments').delete().eq('id', commentId);
  if (error) {
    alert('Không thể xóa bình luận: ' + error.message);
    return;
  }
  await loadComments(activeMemoryId);
  await loadMemories();
}

document.getElementById('comment-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const input = document.getElementById('comment-input');
  const content = input.value.trim();
  if (!content || !activeMemoryId) return;

  const { error } = await supabaseClient.from('fam_comments').insert([{
    memory_id: activeMemoryId,
    member_id: currentUser.id,
    content
  }]);

  if (!error) {
    input.value = '';
    await loadComments(activeMemoryId);
    await loadMemories();
  }
});

// Helper chuyển Blob sang Base64 để gửi lên /api/upload-r2
function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = String(reader.result || '');
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      resolve(base64);
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

// Helper nén & upload cụm 4 ảnh lên Cloudflare R2
async function uploadAndInsertMedia(memoryId, imageFiles, startOrder = 0, onProgress = null) {
  const mediaRows = [];
  let doneCount = 0;
  const batchSize = 4;

  for (let i = 0; i < imageFiles.length; i += batchSize) {
    const batch = imageFiles.slice(i, i + batchSize);
    const results = await Promise.all(batch.map(async (rawFile, idx) => {
      const fileIndex = startOrder + i + idx;
      try {
        const compressed = await compressImage(rawFile, 1600, 0.78);
        const base64Data = await blobToBase64(compressed);
        const fileName = `fam-media/${memoryId}/${Date.now()}_${fileIndex}.jpg`;

        const res = await fetch('/api/upload-r2', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fileName,
            contentType: 'image/jpeg',
            base64Data
          })
        });

        const data = await res.json();

        doneCount++;
        if (onProgress) onProgress(doneCount, imageFiles.length);

        if (!res.ok || !data.url) {
          console.error('Lỗi tải ảnh R2:', rawFile.name, data.error);
          return null;
        }

        return {
          memory_id: memoryId,
          file_url: data.url,
          media_type: 'image',
          sort_order: fileIndex
        };
      } catch (err) {
        console.error('Lỗi nén/tải R2:', rawFile.name, err);
        return null;
      }
    }));

    mediaRows.push(...results.filter(Boolean));
  }

  if (mediaRows.length > 0) {
    await supabaseClient.from('fam_media').insert(mediaRows);
  }
  return mediaRows.length;
}

// Thêm mới hoặc Cập nhật kỷ niệm (Admin)
document.getElementById('m-is-locked').addEventListener('change', (e) => {
  document.getElementById('unlock-date-wrap').classList.toggle('hidden', !e.target.checked);
});

document.getElementById('create-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  btnSubmitMemory.disabled = true;
  const originalBtnText = btnSubmitMemory.textContent;
  btnSubmitMemory.textContent = 'Đang lưu bài...';

  const isLocked = document.getElementById('m-is-locked').checked;
  const payload = {
    title: document.getElementById('m-title').value.trim(),
    category: document.getElementById('m-category').value,
    event_date: document.getElementById('m-date').value,
    location: document.getElementById('m-location').value.trim() || null,
    content: document.getElementById('m-content').value.trim(),
    is_locked: isLocked,
    unlock_date: isLocked ? (document.getElementById('m-unlock-date').value || null) : null
  };

  let targetMemoryId = editingMemoryId;
  let startOrder = 0;

  if (editingMemoryId) {
    const { error } = await supabaseClient
      .from('fam_memories')
      .update(payload)
      .eq('id', editingMemoryId);

    if (error) {
      alert('Không thể cập nhật bài viết: ' + error.message);
      btnSubmitMemory.disabled = false;
      btnSubmitMemory.textContent = originalBtnText;
      return;
    }
    const existing = allMemories.find(m => m.id === editingMemoryId);
    startOrder = (existing?.fam_media || []).length;
  } else {
    payload.author_id = currentUser.id;
    const { data: inserted, error } = await supabaseClient
      .from('fam_memories')
      .insert([payload])
      .select()
      .single();

    if (error) {
      alert('Không thể lưu bài viết: ' + error.message);
      btnSubmitMemory.disabled = false;
      btnSubmitMemory.textContent = originalBtnText;
      return;
    }
    targetMemoryId = inserted.id;
  }

  const fileInput = document.getElementById('m-image-file');
  const imageFiles = fileInput ? Array.from(fileInput.files) : [];
  if (imageFiles.length > 0) {
    const added = await uploadAndInsertMedia(targetMemoryId, imageFiles, startOrder, (done, total) => {
      btnSubmitMemory.textContent = `Đang tải ảnh ${done}/${total}...`;
    });
    startOrder += added;
  }

  const extraUrl = document.getElementById('m-media-url').value.trim();
  if (extraUrl) {
    await supabaseClient.from('fam_media').insert([{
      memory_id: targetMemoryId,
      file_url: extraUrl,
      media_type: document.getElementById('m-media-type').value,
      sort_order: startOrder
    }]);
  }

  const wasEditing = Boolean(editingMemoryId);
  editingMemoryId = null;
  e.target.reset();
  document.getElementById('unlock-date-wrap').classList.add('hidden');
  createModal.classList.add('hidden');
  btnSubmitMemory.disabled = false;
  btnSubmitMemory.textContent = 'Lưu lại';

  await loadMemories();
  if (wasEditing && !detailModal.classList.contains('hidden')) {
    openMemoryDetail(targetMemoryId);
  } else {
    toggleBodyScroll(false);
  }
});

// Sự kiện lọc & đóng/mở Modal
document.querySelectorAll('.nav-item').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.nav-item').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    activeCategory = btn.dataset.category;
    renderMemories();
  });
});

yearFilter.addEventListener('change', (e) => {
  activeYear = e.target.value;
  renderMemories();
});

[btnOpenCreate, btnOpenCreateMobile].forEach(btn => {
  btn.addEventListener('click', () => {
    editingMemoryId = null;
    createModalTitle.textContent = 'Lưu kỷ niệm mới';
    btnSubmitMemory.textContent = 'Lưu lại';
    document.getElementById('create-form').reset();
    document.getElementById('unlock-date-wrap').classList.add('hidden');
    document.getElementById('m-date').value = new Date().toISOString().slice(0, 10);
    createModal.classList.remove('hidden');
    toggleBodyScroll(true);
  });
});

document.querySelectorAll('[data-close]').forEach(el => {
  el.addEventListener('click', () => {
    document.getElementById(el.dataset.close).classList.add('hidden');
    if (detailModal.classList.contains('hidden') && createModal.classList.contains('hidden')) {
      toggleBodyScroll(false);
    }
  });
});

// Hàm nén ảnh tự động trước khi upload
function compressImage(file, maxWidth = 1600, quality = 0.78) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      let { width, height } = img;
      if (width > maxWidth) {
        height = Math.round((height * maxWidth) / width);
        width = maxWidth;
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob((blob) => {
        resolve(blob || file);
      }, 'image/jpeg', quality);
    };
    img.onerror = () => resolve(file);
    img.src = URL.createObjectURL(file);
  });
}

// Tiện ích
function getCategoryIcon(cat) {
  return { trip: '✈️', dining: '🍜', kids_milestone: '🌱', letter: '💌' }[cat] || '🏡';
}
function formatDate(dateStr) {
  if (!dateStr) return '';
  const [y, m, d] = dateStr.split('-');
  return `${d}/${m}/${y}`;
}
function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

init();
```[cite: 1]
---
