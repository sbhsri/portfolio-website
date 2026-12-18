const appEl = document.getElementById('adminApp');
const toastEl = document.getElementById('toast');

let portfolio = null;
let mediaAssets = [];
let storageStatus = null;
let authState = { checked: false, authenticated: false, username: '' };
let loginError = '';
let activeTab = 'sections'; // sections | artworks | media | navigation | about | settings
let selectedCollectionId = '';
let saveStatus = 'saved'; // saved | saving | dirty | error
let saveTimer = null;
let toastTimer = null;

const syncChannel = 'BroadcastChannel' in window ? new BroadcastChannel('portfolio-sync') : null;

const FONT_OPTIONS = [
  { value: '', label: 'Theme Default' },
  { value: "'Poiret One', sans-serif", label: 'Poiret One' },
  { value: "'Nanum Gothic', sans-serif", label: 'Nanum Gothic' },
  { value: "'Roboto', sans-serif", label: 'Roboto' },
  { value: "'Share Tech', sans-serif", label: 'Share Tech' },
  { value: "'Cormorant Garamond', serif", label: 'Cormorant Garamond' },
  { value: "'Playfair Display', serif", label: 'Playfair Display' },
  { value: "'Montserrat', sans-serif", label: 'Montserrat' },
  { value: "'Space Grotesk', sans-serif", label: 'Space Grotesk' },
  { value: "'Inter', sans-serif", label: 'Inter' },
  { value: 'Georgia, serif', label: 'Georgia Serif' }
];

const POSITION_OPTIONS = [
  { value: '', label: 'Default' },
  { value: 'top-left', label: 'Top Left' },
  { value: 'top-center', label: 'Top Center' },
  { value: 'top-right', label: 'Top Right' },
  { value: 'center-left', label: 'Center Left' },
  { value: 'center', label: 'Center' },
  { value: 'center-right', label: 'Center Right' },
  { value: 'bottom-left', label: 'Bottom Left' },
  { value: 'bottom-center', label: 'Bottom Center' },
  { value: 'bottom-right', label: 'Bottom Right' }
];

const ALIGN_OPTIONS = [
  { value: '', label: 'Auto' },
  { value: 'left', label: 'Left' },
  { value: 'center', label: 'Center' },
  { value: 'right', label: 'Right' }
];

function normalizeHexColor(val, fallback = '#ffffff') {
  const s = String(val || '').trim();
  return /^#[0-9a-fA-F]{6}$/.test(s) ? s : fallback;
}

function renderTextStyleGroup(title, pathPrefix, styleObj = {}, showAlign = true) {
  const currentFont = styleObj?.fontFamily || '';
  const currentSize = styleObj?.fontSize ?? '';
  const currentColor = styleObj?.color || '';
  const pickerColor = normalizeHexColor(currentColor, '#ffffff');
  const currentAlign = styleObj?.align || '';

  return `
    <div class="style-group">
      <div class="style-group-title">${escapeHtml(title)}</div>
      <div class="style-row">
        <div class="field">
          <label>Font</label>
          <select class="select" data-bind="${escapeHtml(pathPrefix)}.fontFamily">
            ${FONT_OPTIONS.map((f) => `<option value="${escapeHtml(f.value)}" ${currentFont === f.value ? 'selected' : ''}>${escapeHtml(f.label)}</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label>Size (px)</label>
          <input class="input" type="number" min="8" max="220" placeholder="Auto" data-bind="${escapeHtml(pathPrefix)}.fontSize" value="${escapeHtml(String(currentSize))}" />
        </div>
        <div class="field">
          <label>Text Color</label>
          <div class="color-picker-wrap">
            <input type="color" class="color-swatch" data-color-picker="${escapeHtml(pathPrefix)}.color" value="${escapeHtml(pickerColor)}" title="Pick color" />
            <input type="text" class="input" data-color-hex="${escapeHtml(pathPrefix)}.color" value="${escapeHtml(currentColor)}" placeholder="#ffffff" />
          </div>
        </div>
        ${
          showAlign
            ? `
          <div class="field">
            <label>Align</label>
            <select class="select" data-bind="${escapeHtml(pathPrefix)}.align">
              ${ALIGN_OPTIONS.map((a) => `<option value="${escapeHtml(a.value)}" ${currentAlign === a.value ? 'selected' : ''}>${escapeHtml(a.label)}</option>`).join('')}
            </select>
          </div>
        `
            : '<div></div>'
        }
      </div>
    </div>
  `;
}

function renderPositionGroup(title, posPath, offsetXPath, offsetYPath, alignPath, currentValues = {}) {
  return `
    <div class="style-group">
      <div class="style-group-title">${escapeHtml(title)}</div>
      <div class="style-row">
        <div class="field">
          <label>Anchor Position</label>
          <select class="select" data-bind="${escapeHtml(posPath)}">
            ${POSITION_OPTIONS.map((p) => `<option value="${escapeHtml(p.value)}" ${(currentValues.position || '') === p.value ? 'selected' : ''}>${escapeHtml(p.label)}</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label>Offset X (px)</label>
          <input class="input" type="number" min="-500" max="500" placeholder="0" data-bind="${escapeHtml(offsetXPath)}" value="${escapeHtml(String(currentValues.offsetX ?? 0))}" />
        </div>
        <div class="field">
          <label>Offset Y (px)</label>
          <input class="input" type="number" min="-500" max="500" placeholder="0" data-bind="${escapeHtml(offsetYPath)}" value="${escapeHtml(String(currentValues.offsetY ?? 0))}" />
        </div>
        ${
          alignPath
            ? `
          <div class="field">
            <label>Text Align</label>
            <select class="select" data-bind="${escapeHtml(alignPath)}">
              ${ALIGN_OPTIONS.map((a) => `<option value="${escapeHtml(a.value)}" ${(currentValues.align || '') === a.value ? 'selected' : ''}>${escapeHtml(a.label)}</option>`).join('')}
            </select>
          </div>
        `
            : '<div></div>'
        }
      </div>
    </div>
  `;
}

function uid(prefix = 'id') {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function slugify(str = '') {
  return (
    String(str)
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || uid('collection')
  );
}

function escapeHtml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function showToast(message) {
  toastEl.textContent = message;
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2600);
}

function updateSaveBadge() {
  const badge = document.getElementById('saveBadge');
  if (!badge) return;
  badge.className = 'save-badge';
  if (saveStatus === 'saving') {
    badge.classList.add('saving');
    badge.textContent = 'Saving...';
  } else if (saveStatus === 'dirty') {
    badge.classList.add('saving');
    badge.textContent = 'Pending save...';
  } else if (saveStatus === 'error') {
    badge.classList.add('error');
    badge.textContent = 'Save error';
  } else {
    badge.textContent = 'Saved & Live';
  }
}

function broadcastSync() {
  try {
    if (syncChannel) syncChannel.postMessage({ type: 'portfolio-updated', at: Date.now() });
    localStorage.setItem('portfolio-updated-at', String(Date.now()));
  } catch {
    // Ignore storage quota / channel errors
  }
}

async function savePortfolioNow() {
  clearTimeout(saveTimer);
  saveStatus = 'saving';
  updateSaveBadge();
  try {
    const res = await fetch('/api/portfolio', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(portfolio)
    });
    if (res.status === 401) {
      authState = { checked: true, authenticated: false, username: '' };
      render();
      return;
    }
    if (!res.ok) throw new Error('Failed to save');
    saveStatus = 'saved';
    updateSaveBadge();
    broadcastSync();
  } catch (err) {
    saveStatus = 'error';
    updateSaveBadge();
    showToast(`Save failed: ${err.message}`);
  }
}

function scheduleSave(immediate = false) {
  saveStatus = 'dirty';
  updateSaveBadge();
  clearTimeout(saveTimer);
  if (immediate) {
    savePortfolioNow();
  } else {
    saveTimer = setTimeout(savePortfolioNow, 380);
  }
}

async function uploadImageFile(file) {
  // Prefer direct-to-Cloudinary signed upload when configured (bypasses Vercel's 4.5 MB body limit)
  try {
    const sigRes = await fetch('/api/upload/signature', { method: 'POST' });
    if (sigRes.status === 401) {
      authState = { checked: true, authenticated: false, username: '' };
      render();
      throw new Error('Authentication required.');
    }
    if (sigRes.ok) {
      const sig = await sigRes.json();
      if (sig.direct) {
        const cloudForm = new FormData();
        cloudForm.append('file', file);
        cloudForm.append('api_key', sig.apiKey);
        cloudForm.append('timestamp', String(sig.timestamp));
        cloudForm.append('signature', sig.signature);
        cloudForm.append('folder', sig.folder);

        const cloudRes = await fetch(`https://api.cloudinary.com/v1_1/${encodeURIComponent(sig.cloudName)}/image/upload`, {
          method: 'POST',
          body: cloudForm
        });
        const cloudData = await cloudRes.json();
        if (!cloudRes.ok) {
          throw new Error(cloudData.error?.message || 'Cloudinary upload failed');
        }

        const regRes = await fetch('/api/media/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            url: cloudData.secure_url,
            publicId: cloudData.public_id,
            filename: file.name,
            width: cloudData.width,
            height: cloudData.height,
            bytes: cloudData.bytes,
            format: cloudData.format
          })
        });
        const regData = await regRes.json();
        if (!regRes.ok) throw new Error(regData.error || 'Failed to register media asset');
        await refreshMediaLibrary();
        return regData.url;
      }
    }
  } catch (err) {
    if (err.message === 'Authentication required.') throw err;
    // Fallback to server upload below if signature endpoint isn't direct
    if (!String(err.message).includes('signature')) throw err;
  }

  const formData = new FormData();
  formData.append('file', file);
  const res = await fetch('/api/upload', { method: 'POST', body: formData });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Upload failed');
  await refreshMediaLibrary();
  return data.url;
}

function moveItem(arr, index, delta) {
  const target = index + delta;
  if (target < 0 || target >= arr.length) return false;
  const [moved] = arr.splice(index, 1);
  arr.splice(target, 0, moved);
  return true;
}

function reorderByDrop(arr, fromIdx, toIdx) {
  if (fromIdx === toIdx || fromIdx < 0 || toIdx < 0 || fromIdx >= arr.length || toIdx >= arr.length) {
    return false;
  }
  const [moved] = arr.splice(fromIdx, 1);
  arr.splice(toIdx, 0, moved);
  return true;
}

function getSelectedCollection() {
  const cols = portfolio?.collections || [];
  if (!cols.length) return null;
  let found = cols.find((c) => c.id === selectedCollectionId);
  if (!found) {
    found = cols[0];
    selectedCollectionId = found.id;
  }
  return found;
}

async function loadPortfolio() {
  try {
    const authRes = await fetch('/api/auth/me', { cache: 'no-store' });
    const auth = await authRes.json();
    authState = { checked: true, authenticated: Boolean(auth.authenticated), username: auth.username || '' };
    if (!authState.authenticated) {
      render();
      return;
    }

    const [portRes, statusRes, mediaRes] = await Promise.all([
      fetch('/api/portfolio', { cache: 'no-store' }),
      fetch('/api/storage/status', { cache: 'no-store' }),
      fetch('/api/media', { cache: 'no-store' })
    ]);
    if (statusRes.status === 401 || mediaRes.status === 401) {
      authState = { checked: true, authenticated: false, username: '' };
      render();
      return;
    }
    if (!portRes.ok) throw new Error('Unable to load portfolio');
    portfolio = await portRes.json();
    storageStatus = statusRes.ok ? await statusRes.json() : null;
    mediaAssets = mediaRes.ok ? await mediaRes.json() : [];
    if (!selectedCollectionId && portfolio.collections?.length) {
      selectedCollectionId = portfolio.collections[0].id;
    }
    render();
  } catch (err) {
    appEl.innerHTML = `<div style="padding:40px;text-align:center;">Error loading Admin Panel: ${escapeHtml(err.message)}</div>`;
  }
}

async function refreshMediaLibrary() {
  try {
    const [statusRes, mediaRes] = await Promise.all([
      fetch('/api/storage/status', { cache: 'no-store' }),
      fetch('/api/media', { cache: 'no-store' })
    ]);
    if (statusRes.ok) storageStatus = await statusRes.json();
    if (mediaRes.ok) mediaAssets = await mediaRes.json();
  } catch {
    // Ignore transient refresh failure
  }
}

function renderHeader() {
  return `
    <header class="admin-header">
      <div class="admin-brand">
        <span class="admin-brand-title">${escapeHtml(portfolio.site?.ownerName || 'Portfolio')} — Admin Panel</span>
        <span id="saveBadge" class="save-badge">Saved & Live</span>
        ${authState.username ? `<span class="pill">@${escapeHtml(authState.username)}</span>` : ''}
      </div>
      <div class="admin-header-actions">
        <button type="button" class="btn btn-sm" id="saveNowBtn">Save Now</button>
        <a class="btn btn-sm btn-primary" href="/" target="_blank" rel="noopener noreferrer">View Live Site ↗</a>
        <button type="button" class="btn btn-sm" id="accountQuickBtn">Change Password</button>
        <button type="button" class="btn btn-sm" id="exportJsonBtn">Export JSON</button>
        <label class="btn btn-sm" style="cursor:pointer;">
          Import JSON
          <input type="file" id="importJsonInput" accept="application/json" style="display:none;" />
        </label>
        <button type="button" class="btn btn-sm btn-danger" id="resetDefaultsBtn">Reset Defaults</button>
        <button type="button" class="btn btn-sm" id="logoutBtn">Log Out</button>
      </div>
    </header>
  `;
}

function renderSidebar() {
  const tabs = [
    { id: 'sections', label: 'Sections & Collections' },
    { id: 'artworks', label: 'Artworks & Gallery' },
    { id: 'media', label: 'Media Library & DB' },
    { id: 'navigation', label: 'Navigation & Socials' },
    { id: 'about', label: 'About Page' },
    { id: 'settings', label: 'Site & Identity' }
  ];

  return `
    <aside class="admin-sidebar">
      ${tabs
        .map(
          (t) =>
            `<button type="button" class="nav-tab ${activeTab === t.id ? 'active' : ''}" data-tab="${t.id}">${escapeHtml(t.label)}</button>`
        )
        .join('')}
    </aside>
  `;
}

function renderSectionsTab() {
  const homeSections = portfolio.homeSections || [];
  const collections = portfolio.collections || [];

  const homeSectionsHtml = homeSections
    .map((sec, idx) => {
      const isCore = sec.type === 'hero' || sec.type === 'selected-work';
      const visible = sec.visible !== false;
      return `
        <div class="item-card ${visible ? '' : 'is-hidden'}" draggable="true" data-dnd-list="homeSections" data-dnd-index="${idx}">
          <div class="item-card-top">
            <div class="item-card-left">
              <span class="drag-handle" title="Drag to reorder">⋮⋮</span>
              <div>
                <strong>${escapeHtml(sec.title || sec.type)}</strong>
                <span class="pill" style="margin-left:8px;">${escapeHtml(sec.type)}</span>
                <span class="pill ${visible ? 'visible' : 'hidden'}" style="margin-left:4px;">${visible ? 'Visible' : 'Hidden'}</span>
              </div>
            </div>
            <div class="item-actions">
              <button type="button" class="btn btn-icon" data-move-list="homeSections" data-idx="${idx}" data-dir="-1" title="Move Up">↑</button>
              <button type="button" class="btn btn-icon" data-move-list="homeSections" data-idx="${idx}" data-dir="1" title="Move Down">↓</button>
              <button type="button" class="btn btn-sm" data-toggle-list="homeSections" data-idx="${idx}">${visible ? 'Hide' : 'Show'}</button>
              ${
                isCore
                  ? ''
                  : `<button type="button" class="btn btn-sm btn-danger" data-delete-list="homeSections" data-idx="${idx}">Delete</button>`
              }
            </div>
          </div>
          ${
            sec.type === 'selected-work'
              ? `
            <div class="form-grid">
              <div class="field span-2">
                <label>Section Heading</label>
                <input class="input" data-bind="site.selectedWorkHeading" value="${escapeHtml(portfolio.site?.selectedWorkHeading || 'SELECTED WORK')}" />
              </div>
            </div>
            <details class="style-accordion">
              <summary>Typography & Color ("SELECTED WORK" Heading)</summary>
              <div class="style-accordion-body">
                ${renderTextStyleGroup('Heading Text Style', 'site.selectedWorkHeadingStyle', portfolio.site?.selectedWorkHeadingStyle, false)}
              </div>
            </details>
          `
              : sec.type === 'custom'
              ? `
            <div class="form-grid">
              <div class="field">
                <label>Section Title</label>
                <input class="input" data-list="homeSections" data-idx="${idx}" data-prop="title" value="${escapeHtml(sec.title || '')}" />
              </div>
              <div class="field">
                <label>Banner Image URL (optional)</label>
                <div style="display:flex;gap:6px;">
                  <input class="input" data-list="homeSections" data-idx="${idx}" data-prop="imageUrl" value="${escapeHtml(sec.imageUrl || '')}" />
                  <label class="btn btn-sm" style="white-space:nowrap;">Upload<input type="file" accept="image/*" data-upload-section="${idx}" style="display:none;" /></label>
                </div>
              </div>
              <div class="field">
                <label>Banner Text Placement</label>
                <select class="select" data-bind="homeSections.${idx}.textPlacement">
                  <option value="above" ${sec.textPlacement !== 'overlay' ? 'selected' : ''}>Above Banner Image</option>
                  <option value="overlay" ${sec.textPlacement === 'overlay' ? 'selected' : ''}>Overlay On Banner Image</option>
                </select>
              </div>
              <div class="field span-2">
                <label>Section Body Text (optional)</label>
                <textarea class="textarea" data-list="homeSections" data-idx="${idx}" data-prop="body">${escapeHtml(sec.body || '')}</textarea>
              </div>
            </div>
            <details class="style-accordion">
              <summary>Banner Text Font, Size, Color & Position</summary>
              <div class="style-accordion-body">
                ${renderPositionGroup('Banner Text Position', `homeSections.${idx}.textPosition`, `homeSections.${idx}.offsetX`, `homeSections.${idx}.offsetY`, `homeSections.${idx}.textAlign`, { position: sec.textPosition, offsetX: sec.offsetX, offsetY: sec.offsetY, align: sec.textAlign })}
                ${renderTextStyleGroup('Title Style', `homeSections.${idx}.titleStyle`, sec.titleStyle, true)}
                ${renderTextStyleGroup('Body Text Style', `homeSections.${idx}.bodyStyle`, sec.bodyStyle, true)}
              </div>
            </details>
          `
              : ''
          }
        </div>
      `;
    })
    .join('');

  const collectionsHtml = collections
    .map((col, idx) => {
      const visible = col.visible !== false;
      const artCount = (col.items || []).filter((i) => i.kind === 'artwork').length;
      return `
        <div class="item-card ${visible ? '' : 'is-hidden'}" draggable="true" data-dnd-list="collections" data-dnd-index="${idx}">
          <div class="item-card-top">
            <div class="item-card-left">
              <span class="drag-handle" title="Drag to reorder">⋮⋮</span>
              <img class="thumb-preview" src="${escapeHtml(col.coverImage || '/placeholders/cover-1.svg')}" alt="" />
              <div>
                <strong>${escapeHtml(col.title)}</strong>
                <div class="inline-note">/work/${escapeHtml(col.slug)} · ${artCount} artwork${artCount === 1 ? '' : 's'}</div>
              </div>
              <span class="pill ${visible ? 'visible' : 'hidden'}">${visible ? 'Visible' : 'Hidden'}</span>
            </div>
            <div class="item-actions">
              <button type="button" class="btn btn-sm btn-primary" data-manage-collection="${escapeHtml(col.id)}">Manage Artworks →</button>
              <button type="button" class="btn btn-icon" data-move-list="collections" data-idx="${idx}" data-dir="-1" title="Move Up">↑</button>
              <button type="button" class="btn btn-icon" data-move-list="collections" data-idx="${idx}" data-dir="1" title="Move Down">↓</button>
              <button type="button" class="btn btn-sm" data-toggle-list="collections" data-idx="${idx}">${visible ? 'Hide' : 'Show'}</button>
              <button type="button" class="btn btn-sm btn-danger" data-delete-list="collections" data-idx="${idx}">Delete</button>
            </div>
          </div>

          <div class="form-grid-3">
            <div class="field">
              <label>Collection Title</label>
              <input class="input" data-list="collections" data-idx="${idx}" data-prop="title" value="${escapeHtml(col.title || '')}" />
            </div>
            <div class="field">
              <label>URL Slug</label>
              <input class="input" data-list="collections" data-idx="${idx}" data-prop="slug" value="${escapeHtml(col.slug || '')}" />
            </div>
            <div class="field">
              <label>Subtitle (optional)</label>
              <input class="input" data-list="collections" data-idx="${idx}" data-prop="subtitle" value="${escapeHtml(col.subtitle || '')}" />
            </div>
            <div class="field">
              <label>Grid Cover Thumbnail (1:1)</label>
              <div style="display:flex;gap:6px;">
                <input class="input" data-list="collections" data-idx="${idx}" data-prop="coverImage" value="${escapeHtml(col.coverImage || '')}" />
                <label class="btn btn-sm" style="white-space:nowrap;">Upload<input type="file" accept="image/*" data-upload-col-cover="${idx}" style="display:none;" /></label>
              </div>
            </div>
            <div class="field span-2">
              <label>Collection Page Hero Background Image</label>
              <div style="display:flex;gap:6px;">
                <input class="input" data-list="collections" data-idx="${idx}" data-prop="heroImage" value="${escapeHtml(col.heroImage || '')}" />
                <label class="btn btn-sm" style="white-space:nowrap;">Upload<input type="file" accept="image/*" data-upload-col-hero="${idx}" style="display:none;" /></label>
              </div>
            </div>
          </div>

          <details class="style-accordion">
            <summary>Typography, Color & Text Position (Thumbnail & Collection Hero)</summary>
            <div class="style-accordion-body">
              ${renderPositionGroup('Grid Thumbnail Hover Title Position', `collections.${idx}.thumbPosition`, `collections.${idx}.thumbOffsetX`, `collections.${idx}.thumbOffsetY`, null, { position: col.thumbPosition, offsetX: col.thumbOffsetX, offsetY: col.thumbOffsetY })}
              ${renderTextStyleGroup('Grid Thumbnail Title Style', `collections.${idx}.thumbTitleStyle`, col.thumbTitleStyle, true)}
              ${renderPositionGroup('Collection Page Hero Text Position', `collections.${idx}.heroTextPosition`, `collections.${idx}.heroOffsetX`, `collections.${idx}.heroOffsetY`, `collections.${idx}.heroTextAlign`, { position: col.heroTextPosition, offsetX: col.heroOffsetX, offsetY: col.heroOffsetY, align: col.heroTextAlign })}
              ${renderTextStyleGroup('Hero Owner Label ("Shubhansh Srivastava")', `collections.${idx}.heroOwnerStyle`, col.heroOwnerStyle, true)}
              ${renderTextStyleGroup('Hero Collection Title', `collections.${idx}.heroTitleStyle`, col.heroTitleStyle, true)}
              ${renderTextStyleGroup('Hero Subtitle', `collections.${idx}.heroSubtitleStyle`, col.heroSubtitleStyle, true)}
            </div>
          </details>
        </div>
      `;
    })
    .join('');

  return `
    <section class="section-block">
      <div class="section-head">
        <div>
          <h2>Home Page Sections</h2>
          <p class="section-desc">Reorder, hide/show, or add custom sections to your home page.</p>
        </div>
        <button type="button" class="btn btn-primary" id="addCustomSectionBtn">+ Add Custom Section</button>
      </div>
      <div class="list-stack">${homeSectionsHtml}</div>
    </section>

    <section class="section-block">
      <div class="section-head">
        <div>
          <h2>Selected Work Collections</h2>
          <p class="section-desc">Drag or use arrows to reorder categories on your Selected Work grid.</p>
        </div>
        <button type="button" class="btn btn-primary" id="addCollectionBtn">+ New Collection</button>
      </div>
      <div class="list-stack">${collectionsHtml}</div>
    </section>
  `;
}

function renderArtworksTab() {
  const collections = portfolio.collections || [];
  const col = getSelectedCollection();
  if (!col) {
    return `<div class="card">No collections available. Create one in "Sections & Collections" first.</div>`;
  }

  const items = col.items || [];
  const colIdx = collections.findIndex((c) => c.id === col.id);
  const otherCollections = collections.filter((c) => c.id !== col.id);

  const itemsHtml = items
    .map((item, idx) => {
      const visible = item.visible !== false;
      if (item.kind === 'header') {
        return `
          <div class="item-card ${visible ? '' : 'is-hidden'}" draggable="true" data-dnd-list="collectionItems" data-dnd-index="${idx}">
            <div class="item-card-top">
              <div class="item-card-left">
                <span class="drag-handle" title="Drag to reorder">⋮⋮</span>
                <span class="pill">Section Header</span>
                <input class="input" style="max-width:420px;" data-col-item="${idx}" data-prop="title" value="${escapeHtml(item.title || '')}" placeholder="Section header title..." />
                <span class="pill ${visible ? 'visible' : 'hidden'}">${visible ? 'Visible' : 'Hidden'}</span>
              </div>
              <div class="item-actions">
                <button type="button" class="btn btn-icon" data-move-col-item="${idx}" data-dir="-1">↑</button>
                <button type="button" class="btn btn-icon" data-move-col-item="${idx}" data-dir="1">↓</button>
                <button type="button" class="btn btn-sm" data-toggle-col-item="${idx}">${visible ? 'Hide' : 'Show'}</button>
                <button type="button" class="btn btn-sm btn-danger" data-delete-col-item="${idx}">Delete</button>
              </div>
            </div>
            <details class="style-accordion">
              <summary>Header Font, Size, Color & Alignment</summary>
              <div class="style-accordion-body">
                ${renderTextStyleGroup('Header Style', `collections.${colIdx}.items.${idx}.style`, item.style, true)}
              </div>
            </details>
          </div>
        `;
      }

      return `
        <div class="item-card ${visible ? '' : 'is-hidden'}" draggable="true" data-dnd-list="collectionItems" data-dnd-index="${idx}">
          <div class="item-card-top">
            <div class="item-card-left">
              <span class="drag-handle" title="Drag to reorder">⋮⋮</span>
              <img class="thumb-preview-wide" src="${escapeHtml(item.imageUrl || '')}" alt="" />
              <div>
                <strong>${escapeHtml(item.title || 'Untitled Artwork')}</strong>
                <div class="inline-note">${escapeHtml(item.layout || 'framed')} layout · ${escapeHtml(item.year || 'No year')}</div>
              </div>
              <span class="pill ${visible ? 'visible' : 'hidden'}">${visible ? 'Visible' : 'Hidden'}</span>
            </div>
            <div class="item-actions">
              <label class="btn btn-sm" style="cursor:pointer;">
                Replace Image
                <input type="file" accept="image/*" data-replace-art="${idx}" style="display:none;" />
              </label>
              <button type="button" class="btn btn-sm" data-set-cover="${idx}" title="Use as Collection Grid Cover">Set as Cover</button>
              <button type="button" class="btn btn-sm" data-set-hero="${idx}" title="Use as Collection Hero Background">Set as Hero</button>
              <button type="button" class="btn btn-icon" data-move-col-item="${idx}" data-dir="-1">↑</button>
              <button type="button" class="btn btn-icon" data-move-col-item="${idx}" data-dir="1">↓</button>
              <button type="button" class="btn btn-sm" data-toggle-col-item="${idx}">${visible ? 'Hide' : 'Show'}</button>
              <button type="button" class="btn btn-sm btn-danger" data-delete-col-item="${idx}">Delete</button>
            </div>
          </div>

          <div class="form-grid-3">
            <div class="field">
              <label>Title</label>
              <input class="input" data-col-item="${idx}" data-prop="title" value="${escapeHtml(item.title || '')}" />
            </div>
            <div class="field">
              <label>Year</label>
              <input class="input" data-col-item="${idx}" data-prop="year" value="${escapeHtml(item.year || '')}" />
            </div>
            <div class="field">
              <label>Medium</label>
              <input class="input" data-col-item="${idx}" data-prop="medium" value="${escapeHtml(item.medium || '')}" />
            </div>
            <div class="field">
              <label>Display Layout</label>
              <select class="select" data-col-item="${idx}" data-prop="layout">
                <option value="grid" ${item.layout === 'grid' ? 'selected' : ''}>2-Column Grid (pairs consecutive items)</option>
                <option value="framed" ${item.layout === 'framed' || !item.layout ? 'selected' : ''}>Framed Single (1100px centered)</option>
                <option value="full" ${item.layout === 'full' ? 'selected' : ''}>Full Bleed (edge-to-edge)</option>
              </select>
            </div>
            <div class="field">
              <label>Image URL</label>
              <input class="input" data-col-item="${idx}" data-prop="imageUrl" value="${escapeHtml(item.imageUrl || '')}" />
            </div>
            <div class="field">
              <label>Move to Another Collection</label>
              <div style="display:flex;gap:6px;">
                <select class="select" id="moveTarget-${idx}" ${otherCollections.length ? '' : 'disabled'}>
                  ${
                    otherCollections.length
                      ? otherCollections.map((oc) => `<option value="${escapeHtml(oc.id)}">${escapeHtml(oc.title)}</option>`).join('')
                      : `<option value="">No other collection</option>`
                  }
                </select>
                <button type="button" class="btn btn-sm" data-move-to-col="${idx}" ${otherCollections.length ? '' : 'disabled'}>Move</button>
              </div>
            </div>
            <div class="field span-2">
              <label>Caption / Description (optional)</label>
              <input class="input" data-col-item="${idx}" data-prop="caption" value="${escapeHtml(item.caption || '')}" placeholder="Shown if 'Show Details' is checked" />
            </div>
            <div class="field" style="justify-content:flex-end;">
              <label class="checkbox-row">
                <input type="checkbox" data-col-item-check="${idx}" data-prop="showDetails" ${item.showDetails ? 'checked' : ''} />
                Show details below / on artwork
              </label>
            </div>
          </div>

          <details class="style-accordion">
            <summary>Artwork Text Font, Size, Color & Position</summary>
            <div class="style-accordion-body">
              <div class="form-grid" style="margin-top:0;">
                <div class="field">
                  <label>Text Placement</label>
                  <select class="select" data-bind="collections.${colIdx}.items.${idx}.textPlacement">
                    <option value="below" ${item.textPlacement !== 'overlay' ? 'selected' : ''}>Below Artwork</option>
                    <option value="overlay" ${item.textPlacement === 'overlay' ? 'selected' : ''}>Overlay On Artwork Image</option>
                  </select>
                </div>
              </div>
              ${renderPositionGroup('Artwork Text Position (when Overlay or Offset)', `collections.${colIdx}.items.${idx}.textPosition`, `collections.${colIdx}.items.${idx}.textOffsetX`, `collections.${colIdx}.items.${idx}.textOffsetY`, null, { position: item.textPosition, offsetX: item.textOffsetX, offsetY: item.textOffsetY })}
              ${renderTextStyleGroup('Artwork Title & Caption Style', `collections.${colIdx}.items.${idx}.textStyle`, item.textStyle, true)}
            </div>
          </details>
        </div>
      `;
    })
    .join('');

  return `
    <section class="section-block">
      <div class="section-head">
        <div>
          <h2>Artworks & Gallery</h2>
          <p class="section-desc">Upload, rename, reorder, switch layouts, or move artworks between collections.</p>
        </div>
        <a class="btn btn-sm" href="/work/${escapeHtml(col.slug)}" target="_blank" rel="noopener noreferrer">View Collection ↗</a>
      </div>

      <div class="toolbar-row">
        <label style="color:var(--muted);font-weight:500;">Collection:</label>
        <select class="select" id="collectionSelector" style="max-width:340px;">
          ${collections
            .map(
              (c) =>
                `<option value="${escapeHtml(c.id)}" ${c.id === col.id ? 'selected' : ''}>${escapeHtml(c.title)} (${(c.items || []).filter((i) => i.kind === 'artwork').length})</option>`
            )
            .join('')}
        </select>
        <button type="button" class="btn" id="addArtworkUrlBtn">+ Add Artwork by URL</button>
        <button type="button" class="btn" id="addSectionHeaderBtn">+ Add Section Header</button>
      </div>

      <label class="dropzone" id="artworkDropzone" style="display:block;">
        <div class="dropzone-title">Drop artwork files here or click to upload</div>
        <div class="dropzone-sub">Supports PNG, JPG, WEBP, GIF, SVG, AVIF (up to 35 MB each, multi-file upload supported)</div>
        <input type="file" id="multiArtworkUpload" accept="image/*" multiple style="display:none;" />
      </label>

      <div class="list-stack">
        ${itemsHtml || `<div class="card" style="color:var(--muted);">No artworks or headers in this collection yet. Drop files above to upload!</div>`}
      </div>
    </section>
  `;
}

function renderNavigationTab() {
  const navItems = portfolio.navigation || [];
  const socials = portfolio.socialLinks || [];
  const iconOptions = ['artstation', 'behance', 'linkedin', 'instagram', 'x', 'youtube', 'globe', 'mail'];

  const navHtml = navItems
    .map((item, idx) => {
      const visible = item.visible !== false;
      return `
        <div class="item-card ${visible ? '' : 'is-hidden'}" draggable="true" data-dnd-list="navigation" data-dnd-index="${idx}">
          <div class="item-card-top">
            <div class="item-card-left">
              <span class="drag-handle">⋮⋮</span>
              <strong>${escapeHtml(item.label)}</strong>
              <span class="pill ${visible ? 'visible' : 'hidden'}">${visible ? 'Visible' : 'Hidden'}</span>
            </div>
            <div class="item-actions">
              <button type="button" class="btn btn-icon" data-move-list="navigation" data-idx="${idx}" data-dir="-1">↑</button>
              <button type="button" class="btn btn-icon" data-move-list="navigation" data-idx="${idx}" data-dir="1">↓</button>
              <button type="button" class="btn btn-sm" data-toggle-list="navigation" data-idx="${idx}">${visible ? 'Hide' : 'Show'}</button>
              <button type="button" class="btn btn-sm btn-danger" data-delete-list="navigation" data-idx="${idx}">Delete</button>
            </div>
          </div>
          <div class="form-grid-3">
            <div class="field">
              <label>Label</label>
              <input class="input" data-list="navigation" data-idx="${idx}" data-prop="label" value="${escapeHtml(item.label || '')}" />
            </div>
            <div class="field">
              <label>Path or External URL</label>
              <input class="input" data-list="navigation" data-idx="${idx}" data-prop="path" value="${escapeHtml(item.path || '')}" />
            </div>
            <div class="field">
              <label>Link Type</label>
              <select class="select" data-list="navigation" data-idx="${idx}" data-prop="type">
                <option value="route" ${item.type === 'route' ? 'selected' : ''}>Internal Page Route</option>
                <option value="external" ${item.type === 'external' ? 'selected' : ''}>External URL (New Tab)</option>
              </select>
            </div>
          </div>
        </div>
      `;
    })
    .join('');

  const socialsHtml = socials
    .map((soc, idx) => {
      const visible = soc.visible !== false;
      return `
        <div class="item-card ${visible ? '' : 'is-hidden'}" draggable="true" data-dnd-list="socialLinks" data-dnd-index="${idx}">
          <div class="item-card-top">
            <div class="item-card-left">
              <span class="drag-handle">⋮⋮</span>
              <strong>${escapeHtml(soc.name)}</strong>
              <span class="pill ${visible ? 'visible' : 'hidden'}">${visible ? 'Visible' : 'Hidden'}</span>
            </div>
            <div class="item-actions">
              <button type="button" class="btn btn-icon" data-move-list="socialLinks" data-idx="${idx}" data-dir="-1">↑</button>
              <button type="button" class="btn btn-icon" data-move-list="socialLinks" data-idx="${idx}" data-dir="1">↓</button>
              <button type="button" class="btn btn-sm" data-toggle-list="socialLinks" data-idx="${idx}">${visible ? 'Hide' : 'Show'}</button>
              <button type="button" class="btn btn-sm btn-danger" data-delete-list="socialLinks" data-idx="${idx}">Delete</button>
            </div>
          </div>
          <div class="form-grid-3">
            <div class="field">
              <label>Platform Name</label>
              <input class="input" data-list="socialLinks" data-idx="${idx}" data-prop="name" value="${escapeHtml(soc.name || '')}" />
            </div>
            <div class="field">
              <label>Icon</label>
              <select class="select" data-list="socialLinks" data-idx="${idx}" data-prop="icon">
                ${iconOptions.map((ic) => `<option value="${ic}" ${soc.icon === ic ? 'selected' : ''}>${ic}</option>`).join('')}
              </select>
            </div>
            <div class="field">
              <label>Profile URL</label>
              <input class="input" data-list="socialLinks" data-idx="${idx}" data-prop="url" value="${escapeHtml(soc.url || '')}" placeholder="https://..." />
            </div>
          </div>
        </div>
      `;
    })
    .join('');

  return `
    <section class="section-block">
      <div class="section-head">
        <div>
          <h2>Header Style & Navigation Links</h2>
          <p class="section-desc">Control top navigation links and desktop header layout.</p>
        </div>
        <button type="button" class="btn btn-primary" id="addNavBtn">+ Add Nav Link</button>
      </div>
      <div class="card" style="margin-bottom:14px;">
        <div class="field" style="max-width:380px;">
          <label>Desktop Header Display Mode</label>
          <select class="select" data-bind="site.headerMode">
            <option value="inline" ${portfolio.site?.headerMode !== 'hamburger' ? 'selected' : ''}>Inline Links + Social Icons (Hamburger on Mobile)</option>
            <option value="hamburger" ${portfolio.site?.headerMode === 'hamburger' ? 'selected' : ''}>Minimal Hamburger Only (Reference Exact)</option>
          </select>
        </div>
      </div>
      <div class="list-stack">${navHtml}</div>
    </section>

    <section class="section-block">
      <div class="section-head">
        <div>
          <h2>Social Media Links</h2>
          <p class="section-desc">Displayed as clean SVG logo icons in the header, overlay menu, footer, and About page.</p>
        </div>
        <button type="button" class="btn btn-primary" id="addSocialBtn">+ Add Social Link</button>
      </div>
      <div class="list-stack">${socialsHtml}</div>
    </section>
  `;
}

function renderAboutTab() {
  const about = portfolio.about || {};
  const sections = about.sections || [];

  const sectionsHtml = sections
    .map((sec, idx) => {
      const visible = sec.visible !== false;
      return `
        <div class="item-card ${visible ? '' : 'is-hidden'}" draggable="true" data-dnd-list="aboutSections" data-dnd-index="${idx}">
          <div class="item-card-top">
            <div class="item-card-left">
              <span class="drag-handle">⋮⋮</span>
              <strong>— ${escapeHtml(sec.label)}</strong>
              <span class="pill ${visible ? 'visible' : 'hidden'}">${visible ? 'Visible' : 'Hidden'}</span>
            </div>
            <div class="item-actions">
              <button type="button" class="btn btn-icon" data-move-list="aboutSections" data-idx="${idx}" data-dir="-1">↑</button>
              <button type="button" class="btn btn-icon" data-move-list="aboutSections" data-idx="${idx}" data-dir="1">↓</button>
              <button type="button" class="btn btn-sm" data-toggle-list="aboutSections" data-idx="${idx}">${visible ? 'Hide' : 'Show'}</button>
              <button type="button" class="btn btn-sm btn-danger" data-delete-list="aboutSections" data-idx="${idx}">Delete</button>
            </div>
          </div>
          <div class="form-grid">
            <div class="field">
              <label>Section Label</label>
              <input class="input" data-about-sec="${idx}" data-prop="label" value="${escapeHtml(sec.label || '')}" />
            </div>
            <div class="field">
              <label>Display Format</label>
              <select class="select" data-about-sec="${idx}" data-prop="type">
                <option value="paragraphs" ${sec.type === 'paragraphs' ? 'selected' : ''}>Paragraphs (blank line = new paragraph)</option>
                <option value="list" ${sec.type === 'list' ? 'selected' : ''}>Line-by-Line List (e.g. Softwares)</option>
                <option value="social-links" ${sec.type === 'social-links' ? 'selected' : ''}>Auto Social Links</option>
                <option value="text" ${sec.type === 'text' ? 'selected' : ''}>Plain Text (e.g. Contact Email)</option>
              </select>
            </div>
            ${
              sec.type === 'social-links'
                ? `<div class="field span-2"><div class="inline-note">Automatically renders all visible links from "Navigation & Socials".</div></div>`
                : `
              <div class="field span-2">
                <label>Content</label>
                <textarea class="textarea" style="min-height:110px;" data-about-sec="${idx}" data-prop="content">${escapeHtml(sec.content || '')}</textarea>
              </div>
            `
            }
          </div>
        </div>
      `;
    })
    .join('');

  return `
    <section class="section-block">
      <div class="section-head">
        <div>
          <h2>About Page</h2>
          <p class="section-desc">Edit artist biography, software stack, links, contact details, or add custom sections.</p>
        </div>
        <div style="display:flex;gap:8px;">
          <a class="btn btn-sm" href="/about" target="_blank" rel="noopener noreferrer">Preview About ↗</a>
          <button type="button" class="btn btn-primary" id="addAboutSectionBtn">+ Add About Section</button>
        </div>
      </div>

      <div class="card" style="margin-bottom:16px;">
        <div class="form-grid">
          <div class="field">
            <label>Page Outer Background</label>
            <input class="input" data-bind="about.pageBackground" value="${escapeHtml(about.pageBackground || '#141020')}" />
          </div>
          <div class="field">
            <label>Card Surface Background</label>
            <input class="input" data-bind="about.cardBackground" value="${escapeHtml(about.cardBackground || '#1a1a1a')}" />
          </div>
        </div>
      </div>

      <div class="list-stack">${sectionsHtml}</div>
    </section>
  `;
}

function renderSettingsTab() {
  const site = portfolio.site || {};
  const hero = site.hero || {};

  return `
    <section class="section-block">
      <div class="section-head">
        <div>
          <h2>Global & Identity Settings</h2>
          <p class="section-desc">Configure owner name, tagline, hero cover artwork, and footer text.</p>
        </div>
      </div>

      <div class="card">
        <div class="form-grid">
          <div class="field">
            <label>Owner Name</label>
            <input class="input" data-bind="site.ownerName" value="${escapeHtml(site.ownerName || '')}" />
          </div>
          <div class="field">
            <label>Tagline / Role (under your name)</label>
            <input class="input" data-bind="site.tagline" value="${escapeHtml(site.tagline || '')}" placeholder="e.g. Concept Artist | Illustrator" />
          </div>
          <div class="field">
            <label>Selected Work Heading</label>
            <input class="input" data-bind="site.selectedWorkHeading" value="${escapeHtml(site.selectedWorkHeading || 'SELECTED WORK')}" />
          </div>
          <div class="field">
            <label>Footer Copyright Text</label>
            <input class="input" data-bind="site.footerCopyright" value="${escapeHtml(site.footerCopyright || '©Shubhansh Srivastava')}" />
          </div>
          <div class="field span-2">
            <label class="checkbox-row">
              <input type="checkbox" id="showAdminFooterCheck" ${site.showAdminFooterLink !== false ? 'checked' : ''} />
              Show subtle "Admin" shortcut link in website footer
            </label>
          </div>
        </div>
      </div>
    </section>

    <section class="section-block">
      <div class="section-head">
        <div>
          <h2>Home Hero Cover</h2>
          <p class="section-desc">Full-bleed opening artwork displayed behind your name and tagline.</p>
        </div>
      </div>

      <div class="card">
        <div style="display:flex;gap:16px;align-items:center;flex-wrap:wrap;margin-bottom:14px;">
          <img class="thumb-preview-wide" style="width:160px;height:96px;" src="${escapeHtml(hero.imageUrl || '/placeholders/hero-cover.svg')}" alt="" />
          <label class="btn btn-primary" style="cursor:pointer;">
            Upload New Hero Image
            <input type="file" accept="image/*" id="uploadHeroInput" style="display:none;" />
          </label>
        </div>
        <div class="form-grid-3">
          <div class="field">
            <label>Hero Image URL</label>
            <input class="input" data-bind="site.hero.imageUrl" value="${escapeHtml(hero.imageUrl || '')}" />
          </div>
          <div class="field">
            <label>Image Opacity (0.1 – 1.0)</label>
            <input class="input" type="number" step="0.05" min="0.1" max="1" data-bind="site.hero.imageOpacity" value="${escapeHtml(String(hero.imageOpacity ?? 0.8))}" />
          </div>
          <div class="field">
            <label>Backdrop Color</label>
            <div class="color-picker-wrap">
              <input type="color" class="color-swatch" data-color-picker="site.hero.backgroundColor" value="${escapeHtml(normalizeHexColor(hero.backgroundColor, '#000000'))}" />
              <input class="input" data-color-hex="site.hero.backgroundColor" value="${escapeHtml(hero.backgroundColor || '#000000')}" />
            </div>
          </div>
        </div>

        <details class="style-accordion" open>
          <summary>Hero Text Font, Size, Color & Position</summary>
          <div class="style-accordion-body">
            ${renderPositionGroup('Hero Text Position', 'site.hero.textPosition', 'site.hero.offsetX', 'site.hero.offsetY', 'site.hero.textAlign', { position: hero.textPosition, offsetX: hero.offsetX, offsetY: hero.offsetY, align: hero.textAlign })}
            ${renderTextStyleGroup('Owner Name Typography & Color', 'site.hero.nameStyle', hero.nameStyle, true)}
            ${renderTextStyleGroup('Tagline / Role Typography & Color', 'site.hero.taglineStyle', hero.taglineStyle, true)}
          </div>
        </details>
      </div>
    </section>

    <section class="section-block" id="accountSecuritySection">
      <div class="section-head">
        <div>
          <h2>Admin Account & Password</h2>
          <p class="section-desc">Update your admin login username or change your password.</p>
        </div>
      </div>

      <form class="card" id="changePasswordForm">
        <div class="form-grid">
          <div class="field">
            <label>Admin Username</label>
            <input class="input" id="accNewUsername" value="${escapeHtml(authState.username || '')}" required minlength="3" />
          </div>
          <div class="field">
            <label>Current Password (required)</label>
            <input class="input" type="password" id="accCurrentPassword" required autocomplete="current-password" />
          </div>
          <div class="field">
            <label>New Password (min 6 chars, or leave blank to keep current)</label>
            <input class="input" type="password" id="accNewPassword" minlength="6" autocomplete="new-password" />
          </div>
          <div class="field">
            <label>Confirm New Password</label>
            <input class="input" type="password" id="accConfirmPassword" minlength="6" autocomplete="new-password" />
          </div>
        </div>
        <div style="margin-top:14px;display:flex;align-items:center;gap:12px;">
          <button type="submit" class="btn btn-primary">Update Credentials</button>
          <span class="inline-note" id="accStatusMsg"></span>
        </div>
      </form>
    </section>
  `;
}

function renderLoginScreen() {
  appEl.innerHTML = `
    <div class="login-shell">
      <form class="login-card" id="adminLoginForm">
        <h1 class="login-title">Admin Sign In</h1>
        <p class="login-sub">Shubhansh Srivastava — Portfolio Management</p>
        ${loginError ? `<div class="login-error">${escapeHtml(loginError)}</div>` : ''}
        <div class="field" style="margin-bottom:12px;">
          <label>Username</label>
          <input class="input" id="loginUsername" autocomplete="username" required autofocus />
        </div>
        <div class="field" style="margin-bottom:18px;">
          <label>Password</label>
          <input class="input" type="password" id="loginPassword" autocomplete="current-password" required />
        </div>
        <button type="submit" class="btn btn-primary" style="width:100%;padding:10px 14px;">Sign In</button>
        <div style="margin-top:14px;text-align:center;">
          <a href="/" class="inline-note" style="text-decoration:underline;">← Back to Public Portfolio</a>
        </div>
      </form>
    </div>
  `;

  document.getElementById('adminLoginForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    loginError = '';
    const username = document.getElementById('loginUsername')?.value.trim();
    const password = document.getElementById('loginPassword')?.value || '';
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password })
      });
      const data = await res.json();
      if (!res.ok) {
        loginError = data.error || 'Login failed.';
        render();
        return;
      }
      await loadPortfolio();
    } catch (err) {
      loginError = err.message;
      render();
    }
  });
}

function formatBytes(bytes) {
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function renderMediaTab() {
  const isCloud = storageStatus?.mediaProvider === 'cloudinary';
  const collections = portfolio.collections || [];

  const cardsHtml = (mediaAssets || [])
    .map((m) => {
      const dims = m.width && m.height ? `${m.width}×${m.height}` : '';
      const size = formatBytes(m.bytes);
      const infoLine = [m.provider === 'cloudinary' ? 'Cloudinary' : 'Local', dims, size].filter(Boolean).join(' · ');

      return `
        <div class="media-card">
          <img class="media-card-thumb" src="${escapeHtml(m.url)}" alt="${escapeHtml(m.filename || 'Media')}" loading="lazy" />
          <div class="media-card-body">
            <div class="media-card-name" title="${escapeHtml(m.filename || m.url)}">${escapeHtml(m.filename || m.url)}</div>
            <div class="inline-note">${escapeHtml(infoLine)}</div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <button type="button" class="btn btn-sm" data-copy-media="${escapeHtml(m.url)}">Copy URL</button>
              <button type="button" class="btn btn-sm btn-danger" data-delete-media="${escapeHtml(m.id)}">Delete</button>
            </div>
            ${
              collections.length
                ? `
              <div style="display:flex;gap:6px;margin-top:auto;">
                <select class="select" id="mediaAssignCol-${escapeHtml(m.id)}" style="padding:5px 8px;font-size:12px;">
                  ${collections.map((c) => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.title)}</option>`).join('')}
                </select>
                <button type="button" class="btn btn-sm btn-primary" data-assign-media="${escapeHtml(m.id)}" data-media-url="${escapeHtml(m.url)}" data-media-name="${escapeHtml(m.filename || '')}">Add</button>
              </div>
            `
                : ''
            }
          </div>
        </div>
      `;
    })
    .join('');

  return `
    <section class="section-block">
      <div class="section-head">
        <div>
          <h2>Media Library & Storage</h2>
          <p class="section-desc">Manage uploaded artworks stored on Cloudinary or local disk, backed by SQLite.</p>
        </div>
      </div>

      <div class="storage-banner ${isCloud ? 'cloudinary' : 'local'}">
        <div>
          <strong>Database:</strong> ${escapeHtml(storageStatus?.db || 'SQLite (data/portfolio.db)')}
          <span style="margin:0 8px;">|</span>
          <strong>Media Storage:</strong> ${
            isCloud
              ? `Cloudinary Connected (${escapeHtml(storageStatus.cloudName)} / ${escapeHtml(storageStatus.folder)})`
              : 'Local Fallback (public/uploads/) — add CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET in .env and restart to upload to Cloudinary'
          }
        </div>
        <span class="pill ${isCloud ? 'visible' : 'hidden'}">${isCloud ? 'Cloudinary Active' : 'Local Fallback'}</span>
      </div>

      <label class="dropzone" id="mediaLibraryDropzone" style="display:block;">
        <div class="dropzone-title">Drop files here or click to upload to ${isCloud ? 'Cloudinary' : 'Media Library'}</div>
        <div class="dropzone-sub">Uploaded images appear below and can be added to any collection or copied by URL.</div>
        <input type="file" id="mediaLibraryUploadInput" accept="image/*" multiple style="display:none;" />
      </label>

      ${
        mediaAssets.length
          ? `<div class="media-grid">${cardsHtml}</div>`
          : `<div class="card" style="color:var(--muted);">No uploaded media assets yet. Upload files above or inside any collection's Artworks tab.</div>`
      }
    </section>
  `;
}

function render() {
  if (!authState.checked) return;
  if (!authState.authenticated) {
    renderLoginScreen();
    return;
  }
  if (!portfolio) return;

  let mainHtml = '';
  if (activeTab === 'sections') mainHtml = renderSectionsTab();
  else if (activeTab === 'artworks') mainHtml = renderArtworksTab();
  else if (activeTab === 'media') mainHtml = renderMediaTab();
  else if (activeTab === 'navigation') mainHtml = renderNavigationTab();
  else if (activeTab === 'about') mainHtml = renderAboutTab();
  else if (activeTab === 'settings') mainHtml = renderSettingsTab();

  appEl.innerHTML = `
    ${renderHeader()}
    <div class="admin-layout">
      ${renderSidebar()}
      <main class="admin-main">${mainHtml}</main>
    </div>
  `;

  updateSaveBadge();
  bindEvents();
}

function setNestedValue(obj, path, value) {
  const parts = path.split('.');
  let cur = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    const key = parts[i];
    const nextIsIndex = /^\d+$/.test(parts[i + 1]);
    if (!cur[key] || typeof cur[key] !== 'object') {
      cur[key] = nextIsIndex ? [] : {};
    }
    cur = cur[key];
  }
  cur[parts[parts.length - 1]] = value;
}

function getListRef(name) {
  if (name === 'homeSections') return portfolio.homeSections;
  if (name === 'collections') return portfolio.collections;
  if (name === 'navigation') return portfolio.navigation;
  if (name === 'socialLinks') return portfolio.socialLinks;
  if (name === 'aboutSections') return portfolio.about?.sections;
  if (name === 'collectionItems') return getSelectedCollection()?.items;
  return null;
}

function bindEvents() {
  // Header controls
  document.getElementById('saveNowBtn')?.addEventListener('click', savePortfolioNow);

  document.getElementById('accountQuickBtn')?.addEventListener('click', () => {
    activeTab = 'settings';
    render();
    document.getElementById('accountSecuritySection')?.scrollIntoView({ behavior: 'smooth' });
  });

  document.getElementById('logoutBtn')?.addEventListener('click', async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    authState = { checked: true, authenticated: false, username: '' };
    loginError = '';
    render();
  });

  document.getElementById('changePasswordForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const newUsername = document.getElementById('accNewUsername')?.value.trim();
    const currentPassword = document.getElementById('accCurrentPassword')?.value || '';
    const newPassword = document.getElementById('accNewPassword')?.value || '';
    const confirmPassword = document.getElementById('accConfirmPassword')?.value || '';
    const statusMsg = document.getElementById('accStatusMsg');

    if (newPassword && newPassword !== confirmPassword) {
      if (statusMsg) statusMsg.textContent = 'New passwords do not match.';
      showToast('New passwords do not match.');
      return;
    }

    const res = await fetch('/api/auth/change-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ currentPassword, newUsername, newPassword })
    });
    const data = await res.json();
    if (!res.ok) {
      if (statusMsg) statusMsg.textContent = data.error || 'Update failed.';
      showToast(data.error || 'Update failed.');
      return;
    }
    authState.username = data.username;
    render();
    showToast('Username / password updated.');
  });

  document.getElementById('exportJsonBtn')?.addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(portfolio, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `portfolio-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  });

  document.getElementById('importJsonInput')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (!parsed || typeof parsed !== 'object' || !parsed.collections) {
        throw new Error('Invalid portfolio JSON format.');
      }
      portfolio = parsed;
      selectedCollectionId = portfolio.collections[0]?.id || '';
      await savePortfolioNow();
      render();
      showToast('Imported portfolio JSON.');
    } catch (err) {
      showToast(`Import error: ${err.message}`);
    }
  });

  document.getElementById('resetDefaultsBtn')?.addEventListener('click', async () => {
    if (!window.confirm('Reset all portfolio data to the initial defaults? Uploaded image files stay in /uploads.')) return;
    const res = await fetch('/api/reset', { method: 'POST' });
    if (res.ok) {
      portfolio = await res.json();
      selectedCollectionId = portfolio.collections[0]?.id || '';
      broadcastSync();
      render();
      showToast('Reset to defaults.');
    }
  });

  // Sidebar tabs
  appEl.querySelectorAll('[data-tab]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      activeTab = btn.getAttribute('data-tab');
      if (activeTab === 'media') {
        await refreshMediaLibrary();
      }
      render();
    });
  });

  // Media Library events
  const handleMediaLibraryUpload = async (files) => {
    if (!files?.length) return;
    let count = 0;
    for (const file of files) {
      try {
        await uploadImageFile(file);
        count++;
      } catch (err) {
        showToast(`Failed ${file.name}: ${err.message}`);
      }
    }
    if (count) {
      render();
      showToast(`Uploaded ${count} file${count > 1 ? 's' : ''} to Media Library.`);
    }
  };

  document.getElementById('mediaLibraryUploadInput')?.addEventListener('change', (e) => {
    handleMediaLibraryUpload(Array.from(e.target.files || []));
  });

  const mediaDrop = document.getElementById('mediaLibraryDropzone');
  if (mediaDrop) {
    mediaDrop.addEventListener('dragover', (e) => {
      e.preventDefault();
      mediaDrop.classList.add('drag-active');
    });
    mediaDrop.addEventListener('dragleave', () => mediaDrop.classList.remove('drag-active'));
    mediaDrop.addEventListener('drop', (e) => {
      e.preventDefault();
      mediaDrop.classList.remove('drag-active');
      handleMediaLibraryUpload(Array.from(e.dataTransfer?.files || []));
    });
  }

  appEl.querySelectorAll('[data-copy-media]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const url = btn.getAttribute('data-copy-media');
      try {
        await navigator.clipboard.writeText(url);
        showToast('Image URL copied.');
      } catch {
        showToast(url);
      }
    });
  });

  appEl.querySelectorAll('[data-delete-media]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.getAttribute('data-delete-media');
      if (!window.confirm('Delete this image permanently from storage and Media Library?')) return;
      const res = await fetch(`/api/media/${encodeURIComponent(id)}`, { method: 'DELETE' });
      if (res.ok) {
        await refreshMediaLibrary();
        render();
        showToast('Media deleted.');
      } else {
        const err = await res.json().catch(() => ({}));
        showToast(err.error || 'Delete failed.');
      }
    });
  });

  appEl.querySelectorAll('[data-assign-media]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const mediaId = btn.getAttribute('data-assign-media');
      const url = btn.getAttribute('data-media-url');
      const filename = btn.getAttribute('data-media-name') || 'Artwork';
      const colId = document.getElementById(`mediaAssignCol-${mediaId}`)?.value;
      const targetCol = (portfolio.collections || []).find((c) => c.id === colId);
      if (!targetCol) return;
      targetCol.items = targetCol.items || [];
      targetCol.items.push({
        id: uid('art'),
        kind: 'artwork',
        title: filename.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ') || 'Untitled Artwork',
        year: String(new Date().getFullYear()),
        medium: '',
        caption: '',
        description: '',
        imageUrl: url,
        layout: 'grid',
        showDetails: false,
        visible: true
      });
      await savePortfolioNow();
      showToast(`Added to "${targetCol.title}".`);
    });
  });

  // Bound nested fields
  appEl.querySelectorAll('[data-bind]').forEach((el) => {
    const evt = el.tagName === 'SELECT' ? 'change' : 'input';
    el.addEventListener(evt, () => {
      const path = el.getAttribute('data-bind');
      let val = el.value;
      if (el.type === 'number') {
        val = val === '' ? '' : Number(val);
      }
      setNestedValue(portfolio, path, val);
      scheduleSave(el.tagName === 'SELECT');
    });
  });

  // Synced Color Picker <-> Hex Text Input
  appEl.querySelectorAll('[data-color-picker]').forEach((picker) => {
    const path = picker.getAttribute('data-color-picker');
    const hexInput = appEl.querySelector(`[data-color-hex="${CSS.escape(path)}"]`);
    picker.addEventListener('input', () => {
      if (hexInput) hexInput.value = picker.value;
      setNestedValue(portfolio, path, picker.value);
      scheduleSave(false);
    });
  });

  appEl.querySelectorAll('[data-color-hex]').forEach((hexInput) => {
    const path = hexInput.getAttribute('data-color-hex');
    const picker = appEl.querySelector(`[data-color-picker="${CSS.escape(path)}"]`);
    hexInput.addEventListener('input', () => {
      const val = hexInput.value.trim();
      if (picker) {
        if (/^#[0-9a-fA-F]{6}$/.test(val)) {
          picker.value = val;
        } else if (!val) {
          picker.value = path.endsWith('backgroundColor') ? '#000000' : '#ffffff';
        }
      }
      setNestedValue(portfolio, path, val);
      scheduleSave(false);
    });
  });

  document.getElementById('showAdminFooterCheck')?.addEventListener('change', (e) => {
    portfolio.site.showAdminFooterLink = e.target.checked;
    scheduleSave(true);
  });

  document.getElementById('uploadHeroInput')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const url = await uploadImageFile(file);
      portfolio.site.hero.imageUrl = url;
      await savePortfolioNow();
      render();
      showToast('Hero cover image updated.');
    } catch (err) {
      showToast(err.message);
    }
  });

  // Generic list field binding
  appEl.querySelectorAll('[data-list]').forEach((el) => {
    const evt = el.tagName === 'SELECT' ? 'change' : 'input';
    el.addEventListener(evt, () => {
      const list = getListRef(el.getAttribute('data-list'));
      const idx = Number(el.getAttribute('data-idx'));
      const prop = el.getAttribute('data-prop');
      if (list && list[idx]) {
        list[idx][prop] = el.value;
        scheduleSave(el.tagName === 'SELECT');
      }
    });
  });

  // Generic list move / toggle / delete
  appEl.querySelectorAll('[data-move-list]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const list = getListRef(btn.getAttribute('data-move-list'));
      const idx = Number(btn.getAttribute('data-idx'));
      const dir = Number(btn.getAttribute('data-dir'));
      if (list && moveItem(list, idx, dir)) {
        scheduleSave(true);
        render();
      }
    });
  });

  appEl.querySelectorAll('[data-toggle-list]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const list = getListRef(btn.getAttribute('data-toggle-list'));
      const idx = Number(btn.getAttribute('data-idx'));
      if (list && list[idx]) {
        list[idx].visible = list[idx].visible === false;
        scheduleSave(true);
        render();
      }
    });
  });

  appEl.querySelectorAll('[data-delete-list]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const listName = btn.getAttribute('data-delete-list');
      const list = getListRef(listName);
      const idx = Number(btn.getAttribute('data-idx'));
      if (!list || !list[idx]) return;
      if (!window.confirm('Delete this item?')) return;
      list.splice(idx, 1);
      scheduleSave(true);
      render();
    });
  });

  // Manage collection shortcut
  appEl.querySelectorAll('[data-manage-collection]').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedCollectionId = btn.getAttribute('data-manage-collection');
      activeTab = 'artworks';
      render();
    });
  });

  // Add buttons
  document.getElementById('addCustomSectionBtn')?.addEventListener('click', () => {
    portfolio.homeSections.push({
      id: uid('sec'),
      type: 'custom',
      title: 'New Section',
      body: '',
      imageUrl: '',
      visible: true
    });
    scheduleSave(true);
    render();
  });

  document.getElementById('addCollectionBtn')?.addEventListener('click', () => {
    const title = 'New Collection';
    const newCol = {
      id: uid('col'),
      title,
      slug: slugify(`${title}-${Date.now().toString(36).slice(-3)}`),
      subtitle: '',
      coverImage: '/placeholders/cover-1.svg',
      heroImage: '/placeholders/hero-cover.svg',
      visible: true,
      items: []
    };
    portfolio.collections.push(newCol);
    selectedCollectionId = newCol.id;
    scheduleSave(true);
    render();
  });

  document.getElementById('addNavBtn')?.addEventListener('click', () => {
    portfolio.navigation.push({
      id: uid('nav'),
      label: 'New Link',
      path: '/',
      type: 'route',
      visible: true
    });
    scheduleSave(true);
    render();
  });

  document.getElementById('addSocialBtn')?.addEventListener('click', () => {
    portfolio.socialLinks.push({
      id: uid('soc'),
      name: 'New Platform',
      icon: 'globe',
      url: 'https://',
      visible: true
    });
    scheduleSave(true);
    render();
  });

  document.getElementById('addAboutSectionBtn')?.addEventListener('click', () => {
    portfolio.about.sections.push({
      id: uid('about'),
      label: 'NEW SECTION',
      type: 'paragraphs',
      content: '',
      visible: true
    });
    scheduleSave(true);
    render();
  });

  // Section & Collection image uploads
  appEl.querySelectorAll('[data-upload-section]').forEach((input) => {
    input.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      const idx = Number(input.getAttribute('data-upload-section'));
      if (!file) return;
      try {
        portfolio.homeSections[idx].imageUrl = await uploadImageFile(file);
        await savePortfolioNow();
        render();
        showToast('Banner uploaded.');
      } catch (err) {
        showToast(err.message);
      }
    });
  });

  appEl.querySelectorAll('[data-upload-col-cover]').forEach((input) => {
    input.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      const idx = Number(input.getAttribute('data-upload-col-cover'));
      if (!file) return;
      try {
        portfolio.collections[idx].coverImage = await uploadImageFile(file);
        await savePortfolioNow();
        render();
        showToast('Cover thumbnail uploaded.');
      } catch (err) {
        showToast(err.message);
      }
    });
  });

  appEl.querySelectorAll('[data-upload-col-hero]').forEach((input) => {
    input.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      const idx = Number(input.getAttribute('data-upload-col-hero'));
      if (!file) return;
      try {
        portfolio.collections[idx].heroImage = await uploadImageFile(file);
        await savePortfolioNow();
        render();
        showToast('Collection hero uploaded.');
      } catch (err) {
        showToast(err.message);
      }
    });
  });

  // Artworks tab controls
  document.getElementById('collectionSelector')?.addEventListener('change', (e) => {
    selectedCollectionId = e.target.value;
    render();
  });

  document.getElementById('addSectionHeaderBtn')?.addEventListener('click', () => {
    const col = getSelectedCollection();
    if (!col) return;
    col.items = col.items || [];
    col.items.push({ id: uid('hdr'), kind: 'header', title: 'New Section Header', visible: true });
    scheduleSave(true);
    render();
  });

  document.getElementById('addArtworkUrlBtn')?.addEventListener('click', () => {
    const url = window.prompt('Enter artwork image URL (e.g. /placeholders/cover-1.svg or https://...):');
    if (!url) return;
    const col = getSelectedCollection();
    if (!col) return;
    col.items = col.items || [];
    col.items.push({
      id: uid('art'),
      kind: 'artwork',
      title: 'Untitled Artwork',
      year: String(new Date().getFullYear()),
      medium: '',
      caption: '',
      description: '',
      imageUrl: url.trim(),
      layout: 'framed',
      showDetails: false,
      visible: true
    });
    scheduleSave(true);
    render();
  });

  const handleMultiUpload = async (files) => {
    const col = getSelectedCollection();
    if (!col || !files?.length) return;
    col.items = col.items || [];
    let uploaded = 0;
    for (const file of files) {
      try {
        const url = await uploadImageFile(file);
        const cleanTitle = file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ');
        col.items.push({
          id: uid('art'),
          kind: 'artwork',
          title: cleanTitle,
          year: String(new Date().getFullYear()),
          medium: '',
          caption: '',
          description: '',
          imageUrl: url,
          layout: 'grid',
          showDetails: false,
          visible: true
        });
        uploaded++;
      } catch (err) {
        showToast(`Failed ${file.name}: ${err.message}`);
      }
    }
    if (uploaded) {
      await savePortfolioNow();
      render();
      showToast(`Uploaded ${uploaded} artwork${uploaded > 1 ? 's' : ''}.`);
    }
  };

  document.getElementById('multiArtworkUpload')?.addEventListener('change', (e) => {
    handleMultiUpload(Array.from(e.target.files || []));
  });

  const dropzone = document.getElementById('artworkDropzone');
  if (dropzone) {
    dropzone.addEventListener('dragover', (e) => {
      e.preventDefault();
      dropzone.classList.add('drag-active');
    });
    dropzone.addEventListener('dragleave', () => dropzone.classList.remove('drag-active'));
    dropzone.addEventListener('drop', (e) => {
      e.preventDefault();
      dropzone.classList.remove('drag-active');
      handleMultiUpload(Array.from(e.dataTransfer?.files || []));
    });
  }

  // Collection items bindings
  appEl.querySelectorAll('[data-col-item]').forEach((el) => {
    const evt = el.tagName === 'SELECT' ? 'change' : 'input';
    el.addEventListener(evt, () => {
      const col = getSelectedCollection();
      const idx = Number(el.getAttribute('data-col-item'));
      const prop = el.getAttribute('data-prop');
      if (col?.items?.[idx]) {
        col.items[idx][prop] = el.value;
        scheduleSave(el.tagName === 'SELECT');
      }
    });
  });

  appEl.querySelectorAll('[data-col-item-check]').forEach((el) => {
    el.addEventListener('change', () => {
      const col = getSelectedCollection();
      const idx = Number(el.getAttribute('data-col-item-check'));
      const prop = el.getAttribute('data-prop');
      if (col?.items?.[idx]) {
        col.items[idx][prop] = el.checked;
        scheduleSave(true);
      }
    });
  });

  appEl.querySelectorAll('[data-move-col-item]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const col = getSelectedCollection();
      const idx = Number(btn.getAttribute('data-move-col-item'));
      const dir = Number(btn.getAttribute('data-dir'));
      if (col?.items && moveItem(col.items, idx, dir)) {
        scheduleSave(true);
        render();
      }
    });
  });

  appEl.querySelectorAll('[data-toggle-col-item]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const col = getSelectedCollection();
      const idx = Number(btn.getAttribute('data-toggle-col-item'));
      if (col?.items?.[idx]) {
        col.items[idx].visible = col.items[idx].visible === false;
        scheduleSave(true);
        render();
      }
    });
  });

  appEl.querySelectorAll('[data-delete-col-item]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const col = getSelectedCollection();
      const idx = Number(btn.getAttribute('data-delete-col-item'));
      if (!col?.items?.[idx]) return;
      if (!window.confirm('Delete this item from the collection?')) return;
      col.items.splice(idx, 1);
      scheduleSave(true);
      render();
    });
  });

  appEl.querySelectorAll('[data-replace-art]').forEach((input) => {
    input.addEventListener('change', async (e) => {
      const col = getSelectedCollection();
      const idx = Number(input.getAttribute('data-replace-art'));
      const file = e.target.files?.[0];
      if (!file || !col?.items?.[idx]) return;
      try {
        col.items[idx].imageUrl = await uploadImageFile(file);
        await savePortfolioNow();
        render();
        showToast('Artwork image replaced.');
      } catch (err) {
        showToast(err.message);
      }
    });
  });

  appEl.querySelectorAll('[data-set-cover]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const col = getSelectedCollection();
      const idx = Number(btn.getAttribute('data-set-cover'));
      if (col?.items?.[idx]?.imageUrl) {
        col.coverImage = col.items[idx].imageUrl;
        scheduleSave(true);
        showToast('Collection cover thumbnail updated.');
      }
    });
  });

  appEl.querySelectorAll('[data-set-hero]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const col = getSelectedCollection();
      const idx = Number(btn.getAttribute('data-set-hero'));
      if (col?.items?.[idx]?.imageUrl) {
        col.heroImage = col.items[idx].imageUrl;
        scheduleSave(true);
        showToast('Collection hero cover updated.');
      }
    });
  });

  appEl.querySelectorAll('[data-move-to-col]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const col = getSelectedCollection();
      const idx = Number(btn.getAttribute('data-move-to-col'));
      const select = document.getElementById(`moveTarget-${idx}`);
      const targetId = select?.value;
      const targetCol = (portfolio.collections || []).find((c) => c.id === targetId);
      if (!col || !targetCol || !col.items?.[idx]) return;
      const [moved] = col.items.splice(idx, 1);
      targetCol.items = targetCol.items || [];
      targetCol.items.push(moved);
      scheduleSave(true);
      render();
      showToast(`Moved to "${targetCol.title}".`);
    });
  });

  // About section bindings
  appEl.querySelectorAll('[data-about-sec]').forEach((el) => {
    const evt = el.tagName === 'SELECT' ? 'change' : 'input';
    el.addEventListener(evt, () => {
      const idx = Number(el.getAttribute('data-about-sec'));
      const prop = el.getAttribute('data-prop');
      if (portfolio.about?.sections?.[idx]) {
        portfolio.about.sections[idx][prop] = el.value;
        scheduleSave(el.tagName === 'SELECT');
        if (prop === 'type') render();
      }
    });
  });

  // Drag-and-drop reordering across all lists
  let dragListName = null;
  let dragFromIdx = null;

  appEl.querySelectorAll('[data-dnd-list]').forEach((card) => {
    card.addEventListener('dragstart', (e) => {
      // Allow text selection inside inputs without triggering card drag
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) {
        e.preventDefault();
        return;
      }
      dragListName = card.getAttribute('data-dnd-list');
      dragFromIdx = Number(card.getAttribute('data-dnd-index'));
      e.dataTransfer.effectAllowed = 'move';
    });

    card.addEventListener('dragover', (e) => {
      if (card.getAttribute('data-dnd-list') !== dragListName) return;
      e.preventDefault();
      card.classList.add('drag-over');
    });

    card.addEventListener('dragleave', () => {
      card.classList.remove('drag-over');
    });

    card.addEventListener('drop', (e) => {
      card.classList.remove('drag-over');
      if (card.getAttribute('data-dnd-list') !== dragListName) return;
      e.preventDefault();
      const toIdx = Number(card.getAttribute('data-dnd-index'));
      const list = getListRef(dragListName);
      if (list && reorderByDrop(list, dragFromIdx, toIdx)) {
        scheduleSave(true);
        render();
      }
      dragListName = null;
      dragFromIdx = null;
    });
  });
}

loadPortfolio();
