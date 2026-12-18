import { getSocialIconSvg } from './icons.js';

const appEl = document.getElementById('app');

let portfolio = null;
let menuOpen = false;
let lightboxState = {
  open: false,
  items: [],
  index: 0
};

function escapeHtml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeUrl(url = '') {
  const trimmed = String(url).trim();
  if (!trimmed) return '#';
  if (trimmed.startsWith('/') || trimmed.startsWith('http://') || trimmed.startsWith('https://') || trimmed.startsWith('mailto:')) {
    return trimmed;
  }
  return 'https://' + trimmed;
}

const VALID_ANCHORS = new Set([
  'top-left',
  'top-center',
  'top-right',
  'center-left',
  'center',
  'center-right',
  'bottom-left',
  'bottom-center',
  'bottom-right'
]);

function getAnchorClass(position, fallback = 'center') {
  const pos = VALID_ANCHORS.has(position) ? position : fallback;
  return `anchor-container anchor-${pos}`;
}

function buildTextInlineStyle(styleObj = {}) {
  if (!styleObj || typeof styleObj !== 'object') return '';
  const parts = [];
  if (styleObj.fontFamily) parts.push(`font-family: ${styleObj.fontFamily}`);
  if (styleObj.fontSize !== undefined && styleObj.fontSize !== '' && Number(styleObj.fontSize) > 0) {
    parts.push(`font-size: ${Number(styleObj.fontSize)}px`);
  }
  if (styleObj.color) parts.push(`color: ${styleObj.color}`);
  if (styleObj.align) parts.push(`text-align: ${styleObj.align}`);
  return parts.join('; ');
}

function buildOffsetStyle(styleObj = {}) {
  if (!styleObj || typeof styleObj !== 'object') return '';
  const x = Number(styleObj.offsetX) || 0;
  const y = Number(styleObj.offsetY) || 0;
  const parts = [];
  if (x !== 0 || y !== 0) {
    parts.push(`transform: translate(${x}px, ${y}px)`);
  }
  if (styleObj.align) parts.push(`text-align: ${styleObj.align}`);
  return parts.join('; ');
}

async function loadPortfolio(silent = false) {
  try {
    const res = await fetch('/api/portfolio', { cache: 'no-store' });
    if (!res.ok) throw new Error('Failed to load portfolio data');
    portfolio = await res.json();
    render();
  } catch (err) {
    if (!silent) {
      appEl.innerHTML = `<div class="empty-collection">Unable to load portfolio data.<br/>${escapeHtml(err.message)}</div>`;
    }
  }
}

function navigate(path) {
  if (path === window.location.pathname) {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    return;
  }
  window.history.pushState({}, '', path);
  menuOpen = false;
  closeLightbox(false);
  window.scrollTo(0, 0);
  render();
}

function getVisibleCollections() {
  return (portfolio?.collections || []).filter((c) => c.visible !== false);
}

function getVisibleNav() {
  return (portfolio?.navigation || []).filter((n) => n.visible !== false);
}

function getVisibleSocials() {
  return (portfolio?.socialLinks || []).filter((s) => s.visible !== false);
}

function renderTopNav(isOverlayHeader) {
  const navItems = getVisibleNav();
  const socials = getVisibleSocials();
  const currentPath = window.location.pathname;
  const isHamburgerOnly = portfolio?.site?.headerMode === 'hamburger';

  const linksHtml = navItems
    .map((item) => {
      const target = item.path || '/';
      const isActive =
        target === '/'
          ? currentPath === '/' || currentPath.startsWith('/work/')
          : currentPath === target;
      if (item.type === 'external') {
        return `<a class="top-nav-link" href="${escapeHtml(safeUrl(target))}" target="_blank" rel="noopener noreferrer">${escapeHtml(item.label)}</a>`;
      }
      return `<a class="top-nav-link ${isActive ? 'active' : ''}" href="${escapeHtml(target)}" data-nav="true">${escapeHtml(item.label)}</a>`;
    })
    .join('');

  const socialsHtml = socials
    .map(
      (s) => `
      <a class="top-social-icon" href="${escapeHtml(safeUrl(s.url))}" target="_blank" rel="noopener noreferrer" aria-label="${escapeHtml(s.name)}" title="${escapeHtml(s.name)}">
        ${getSocialIconSvg(s.icon)}
      </a>`
    )
    .join('');

  return `
    <header class="top-nav ${isOverlayHeader ? 'is-overlay' : 'is-solid'}">
      <a class="top-nav-brand" href="/" data-nav="true">${escapeHtml(portfolio?.site?.ownerName || '')}</a>
      <div class="top-nav-right">
        ${
          isHamburgerOnly
            ? ''
            : `
          <nav class="top-nav-links" aria-label="Primary Navigation">
            ${linksHtml}
          </nav>
          <div class="top-nav-socials" aria-label="Social Links">
            ${socialsHtml}
          </div>
        `
        }
        <button class="hamburger-btn ${isHamburgerOnly ? 'always-visible' : ''}" id="openMenuBtn" aria-label="Open menu" aria-expanded="${menuOpen}">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
            <line x1="3" y1="6" x2="21" y2="6"></line>
            <line x1="3" y1="12" x2="21" y2="12"></line>
            <line x1="3" y1="18" x2="21" y2="18"></line>
          </svg>
        </button>
      </div>
    </header>
  `;
}

function renderNavOverlay() {
  const navItems = getVisibleNav();
  const socials = getVisibleSocials();
  const currentPath = window.location.pathname;

  const navHtml = navItems
    .map((item) => {
      const target = item.path || '/';
      const isActive =
        target === '/'
          ? currentPath === '/' || currentPath.startsWith('/work/')
          : currentPath === target;
      if (item.type === 'external') {
        return `<a class="nav-overlay-item" href="${escapeHtml(safeUrl(target))}" target="_blank" rel="noopener noreferrer">${escapeHtml(item.label)}</a>`;
      }
      return `<a class="nav-overlay-item ${isActive ? 'active' : ''}" href="${escapeHtml(target)}" data-nav="true">${escapeHtml(item.label)}</a>`;
    })
    .join('');

  const socialTextHtml = socials
    .map(
      (s) =>
        `<a class="nav-overlay-item" href="${escapeHtml(safeUrl(s.url))}" target="_blank" rel="noopener noreferrer">${escapeHtml(s.name)}</a>`
    )
    .join('');

  return `
    <div class="nav-overlay ${menuOpen ? 'open' : ''}" id="navOverlay" aria-hidden="${!menuOpen}">
      <button class="nav-overlay-close" id="closeMenuBtn" aria-label="Close menu">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
          <line x1="5" y1="5" x2="19" y2="19"></line>
          <line x1="19" y1="5" x2="5" y2="19"></line>
        </svg>
      </button>
      <nav class="nav-overlay-list" aria-label="Overlay Navigation">
        ${navHtml}
        ${socialTextHtml}
      </nav>
    </div>
  `;
}

function renderFooter(bgColor = '') {
  const socials = getVisibleSocials();
  const copyright = portfolio?.site?.footerCopyright || '©Shubhansh Srivastava';
  const showAdmin = portfolio?.site?.showAdminFooterLink !== false;

  const socialsHtml = socials
    .map(
      (s) => `
      <a class="footer-social-icon" href="${escapeHtml(safeUrl(s.url))}" target="_blank" rel="noopener noreferrer" aria-label="${escapeHtml(s.name)}" title="${escapeHtml(s.name)}">
        ${getSocialIconSvg(s.icon)}
      </a>`
    )
    .join('');

  return `
    <footer class="site-footer" ${bgColor ? `style="background-color: ${escapeHtml(bgColor)};"` : ''}>
      <div class="site-footer-inner">
        <div class="footer-left">
          <span>${escapeHtml(copyright)}</span>
          ${showAdmin ? `<a class="footer-admin-link" href="/admin">Admin</a>` : ''}
        </div>
        <div class="footer-socials" aria-label="Footer Social Links">
          ${socialsHtml}
        </div>
      </div>
    </footer>
  `;
}

function renderHomePage() {
  const site = portfolio?.site || {};
  const sections = (portfolio?.homeSections || []).filter((s) => s.visible !== false);
  const collections = getVisibleCollections();
  const hasHero = sections.some((s) => s.type === 'hero');

  document.title = site.ownerName || 'Portfolio';
  document.body.style.backgroundColor = '#181818';

  const sectionsHtml = sections
    .map((sec) => {
      if (sec.type === 'hero') {
        const hero = site.hero || {};
        const opacity = hero.imageOpacity ?? 0.8;
        const bg = hero.backgroundColor || '#000000';
        const anchorCls = getAnchorClass(hero.textPosition, 'bottom-center');
        const containerStyle = buildOffsetStyle({
          offsetX: hero.offsetX,
          offsetY: hero.offsetY,
          align: hero.textAlign
        });
        const nameStyle = buildTextInlineStyle(hero.nameStyle);
        const tagStyle = buildTextInlineStyle(hero.taglineStyle);

        return `
          <section class="hero-cover ${anchorCls}" style="background-color: ${escapeHtml(bg)};">
            ${
              hero.imageUrl
                ? `<img class="hero-cover-bg" src="${escapeHtml(hero.imageUrl)}" alt="" style="opacity: ${escapeHtml(String(opacity))};" />`
                : ''
            }
            <div class="hero-cover-content anchor-text" style="${escapeHtml(containerStyle)}">
              <h1 class="hero-owner-name" style="${escapeHtml(nameStyle)}">${escapeHtml(site.ownerName || 'Shubhansh Srivastava')}</h1>
              ${site.tagline ? `<p class="hero-tagline" style="${escapeHtml(tagStyle)}">${escapeHtml(site.tagline)}</p>` : ''}
            </div>
          </section>
        `;
      }

      if (sec.type === 'selected-work') {
        const headingStyle = buildTextInlineStyle(site.selectedWorkHeadingStyle);
        const cardsHtml = collections
          .map((col) => {
            const thumbAnchor = getAnchorClass(col.thumbPosition, 'center');
            const thumbTitleStyle = [
              buildTextInlineStyle(col.thumbTitleStyle),
              buildOffsetStyle({ offsetX: col.thumbOffsetX, offsetY: col.thumbOffsetY })
            ]
              .filter(Boolean)
              .join('; ');

            return `
            <a class="collection-thumb" href="/work/${escapeHtml(col.slug)}" data-nav="true" aria-label="${escapeHtml(col.title)}">
              <img src="${escapeHtml(col.coverImage || '/placeholders/cover-1.svg')}" alt="${escapeHtml(col.title)}" loading="lazy" />
              <div class="collection-thumb-overlay"></div>
              <div class="collection-thumb-title-wrap ${thumbAnchor}">
                <h3 class="collection-thumb-title anchor-text" style="${escapeHtml(thumbTitleStyle)}">${escapeHtml(col.title)}</h3>
              </div>
            </a>
          `;
          })
          .join('');

        return `
          <section class="selected-work-section">
            <div class="selected-work-header">
              <h2 class="selected-work-heading" style="${escapeHtml(headingStyle)}">${escapeHtml(site.selectedWorkHeading || sec.title || 'SELECTED WORK')}</h2>
            </div>
            <div class="portfolio-grid-wrap">
              ${
                collections.length
                  ? `<div class="portfolio-grid">${cardsHtml}</div>`
                  : `<div class="empty-collection">No visible collections yet. Add or show collections in the <a href="/admin" style="text-decoration:underline;color:#fff;">Admin Panel</a>.</div>`
              }
            </div>
          </section>
        `;
      }

      // Custom section (text / banner) created in Admin Panel
      const titleStyle = buildTextInlineStyle(sec.titleStyle);
      const bodyStyle = buildTextInlineStyle(sec.bodyStyle);
      const bannerAnchor = getAnchorClass(sec.textPosition, 'center');
      const bannerContentStyle = buildOffsetStyle({
        offsetX: sec.offsetX,
        offsetY: sec.offsetY,
        align: sec.textAlign
      });

      if (sec.imageUrl && sec.textPlacement === 'overlay') {
        return `
          <section class="custom-section-block">
            <div class="custom-banner-overlay-wrap">
              <img src="${escapeHtml(sec.imageUrl)}" alt="${escapeHtml(sec.title || '')}" />
              <div class="custom-banner-overlay-content ${bannerAnchor}">
                <div class="anchor-text" style="${escapeHtml(bannerContentStyle)}">
                  ${sec.title ? `<h2 class="custom-section-title" style="${escapeHtml(titleStyle)}">${escapeHtml(sec.title)}</h2>` : ''}
                  ${sec.body ? `<div class="custom-section-body" style="${escapeHtml(bodyStyle)}">${escapeHtml(sec.body)}</div>` : ''}
                </div>
              </div>
            </div>
          </section>
        `;
      }

      return `
        <section class="custom-section-block">
          <div class="custom-section-inner" style="${escapeHtml(bannerContentStyle)}">
            ${sec.title ? `<h2 class="custom-section-title" style="${escapeHtml(titleStyle)}">${escapeHtml(sec.title)}</h2>` : ''}
            ${sec.body ? `<div class="custom-section-body" style="${escapeHtml(bodyStyle)}">${escapeHtml(sec.body)}</div>` : ''}
            ${sec.imageUrl ? `<img class="custom-section-banner-img" src="${escapeHtml(sec.imageUrl)}" alt="${escapeHtml(sec.title || '')}" />` : ''}
          </div>
        </section>
      `;
    })
    .join('');

  return `
    ${renderTopNav(hasHero)}
    <main class="site-main">
      ${sectionsHtml}
    </main>
    ${renderFooter('#181818')}
  `;
}

function renderArtworkFigure(art, idx) {
  const metaParts = [];
  if (art.year) metaParts.push(art.year);
  if (art.medium) metaParts.push(art.medium);
  const subLine = metaParts.join(' · ');

  const showDetails = Boolean(art.showDetails && (art.title || subLine || art.caption || art.description));
  const textStyle = buildTextInlineStyle(art.textStyle);
  const offsetStyle = buildOffsetStyle({
    offsetX: art.textOffsetX,
    offsetY: art.textOffsetY,
    align: art.textStyle?.align
  });
  const isOverlayText = showDetails && art.textPlacement === 'overlay';
  const anchorCls = getAnchorClass(art.textPosition, 'bottom-left');

  const metaInner = showDetails
    ? `
      ${art.title ? `<div class="artwork-meta-title" style="${escapeHtml(textStyle)}">${escapeHtml(art.title)}</div>` : ''}
      ${subLine ? `<div class="artwork-meta-sub" style="${escapeHtml(textStyle)}">${escapeHtml(subLine)}</div>` : ''}
      ${art.caption ? `<div class="artwork-meta-caption" style="${escapeHtml(textStyle)}">${escapeHtml(art.caption)}</div>` : ''}
      ${art.description ? `<div class="artwork-meta-caption" style="${escapeHtml(textStyle)}">${escapeHtml(art.description)}</div>` : ''}
    `
    : '';

  return `
    <figure class="artwork-figure">
      <button type="button" class="artwork-zoom-trigger" data-lightbox-index="${idx}" aria-label="View ${escapeHtml(art.title || 'artwork')} in lightbox">
        <img src="${escapeHtml(art.imageUrl)}" alt="${escapeHtml(art.title || 'Artwork')}" loading="lazy" />
      </button>
      ${
        isOverlayText
          ? `<figcaption class="artwork-overlay-text ${anchorCls}"><div class="anchor-text" style="${escapeHtml(offsetStyle)}">${metaInner}</div></figcaption>`
          : showDetails
          ? `<figcaption class="artwork-meta" style="${escapeHtml(offsetStyle)}">${metaInner}</figcaption>`
          : ''
      }
    </figure>
  `;
}

function renderCollectionPage(slug) {
  const collections = getVisibleCollections();
  const currentIndex = collections.findIndex((c) => c.slug === slug);
  const collection = collections[currentIndex];

  if (!collection) {
    document.title = `Not Found — ${portfolio?.site?.ownerName || ''}`;
    document.body.style.backgroundColor = '#1e1e1e';
    return `
      ${renderTopNav(false)}
      <main class="site-main">
        <div class="empty-collection">
          Collection not found.<br/>
          <a href="/" data-nav="true" style="color:#fff;text-decoration:underline;">Return to Work</a>
        </div>
      </main>
      ${renderFooter('#1e1e1e')}
    `;
  }

  document.title = `${collection.title} — ${portfolio?.site?.ownerName || ''}`;
  document.body.style.backgroundColor = '#1e1e1e';

  const visibleItems = (collection.items || []).filter((i) => i.visible !== false);
  const lightboxArtworks = [];

  // Group consecutive "grid" artworks into 2-column grid containers
  const blocksHtml = [];
  let gridBuffer = [];

  const flushGrid = () => {
    if (!gridBuffer.length) return;
    blocksHtml.push(`<div class="artwork-grid-2">${gridBuffer.join('')}</div>`);
    gridBuffer = [];
  };

  for (const item of visibleItems) {
    if (item.kind === 'header') {
      flushGrid();
      const hdrStyle = buildTextInlineStyle(item.style);
      const hdrWrapStyle = item.style?.align ? `text-align: ${item.style.align}` : '';
      blocksHtml.push(`
        <div class="project-section-header" style="${escapeHtml(hdrWrapStyle)}">
          <h2 style="${escapeHtml(hdrStyle)}">${escapeHtml(item.title)}</h2>
        </div>
      `);
      continue;
    }

    if (item.kind === 'artwork' && item.imageUrl) {
      const artIdx = lightboxArtworks.length;
      lightboxArtworks.push(item);
      const figHtml = renderArtworkFigure(item, artIdx);

      if (item.layout === 'grid') {
        gridBuffer.push(figHtml);
      } else if (item.layout === 'full') {
        flushGrid();
        blocksHtml.push(`<div class="artwork-block-full">${figHtml}</div>`);
      } else {
        flushGrid();
        blocksHtml.push(`<div class="artwork-block-framed">${figHtml}</div>`);
      }
    }
  }
  flushGrid();

  lightboxState.items = lightboxArtworks;

  const prevCollection = currentIndex > 0 ? collections[currentIndex - 1] : null;
  const nextCollection = currentIndex < collections.length - 1 ? collections[currentIndex + 1] : null;

  const heroImage = collection.heroImage || collection.coverImage || '/placeholders/hero-cover.svg';
  const heroAnchor = getAnchorClass(collection.heroTextPosition, 'center');
  const heroOffsetStyle = buildOffsetStyle({
    offsetX: collection.heroOffsetX,
    offsetY: collection.heroOffsetY,
    align: collection.heroTextAlign
  });
  const ownerStyle = buildTextInlineStyle(collection.heroOwnerStyle);
  const titleStyle = buildTextInlineStyle(collection.heroTitleStyle);
  const subtitleStyle = buildTextInlineStyle(collection.heroSubtitleStyle);

  return `
    ${renderTopNav(true)}
    <main class="site-main project-page">
      <section class="project-hero ${heroAnchor}">
        <img class="project-hero-bg" src="${escapeHtml(heroImage)}" alt="" />
        <div class="project-hero-content anchor-text" style="${escapeHtml(heroOffsetStyle)}">
          <p class="project-hero-owner" style="${escapeHtml(ownerStyle)}">${escapeHtml(portfolio?.site?.ownerName || 'Shubhansh Srivastava')}</p>
          <h1 class="project-hero-title" style="${escapeHtml(titleStyle)}">${escapeHtml(collection.title)}</h1>
          ${collection.subtitle ? `<p class="project-hero-subtitle" style="${escapeHtml(subtitleStyle)}">${escapeHtml(collection.subtitle)}</p>` : ''}
        </div>
      </section>

      <section class="project-blocks">
        ${
          blocksHtml.length
            ? blocksHtml.join('')
            : `<div class="empty-collection">No artworks in this collection yet. Upload artworks in the <a href="/admin" style="text-decoration:underline;color:#fff;">Admin Panel</a>.</div>`
        }
      </section>

      ${
        prevCollection || nextCollection
          ? `
        <div class="project-nav-wrap">
          <nav class="project-nav" aria-label="Project Navigation">
            ${
              prevCollection
                ? `
              <a class="project-nav-link prev" href="/work/${escapeHtml(prevCollection.slug)}" data-nav="true">
                <svg class="project-nav-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"></polyline></svg>
                <span>
                  <span class="project-nav-label">PREV PROJECT</span>
                  <span class="project-nav-title">${escapeHtml(prevCollection.title)}</span>
                </span>
              </a>
            `
                : '<span></span>'
            }
            ${
              nextCollection
                ? `
              <a class="project-nav-link next" href="/work/${escapeHtml(nextCollection.slug)}" data-nav="true">
                <span>
                  <span class="project-nav-label">NEXT PROJECT</span>
                  <span class="project-nav-title">${escapeHtml(nextCollection.title)}</span>
                </span>
                <svg class="project-nav-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"></polyline></svg>
              </a>
            `
                : ''
            }
          </nav>
        </div>
      `
          : ''
      }
    </main>
    ${renderFooter('#1e1e1e')}
  `;
}

function renderAboutPage() {
  const about = portfolio?.about || {};
  const pageBg = about.pageBackground || '#141020';
  const cardBg = about.cardBackground || '#1a1a1a';
  const sections = (about.sections || []).filter((s) => s.visible !== false);
  const socials = getVisibleSocials();

  document.title = `About — ${portfolio?.site?.ownerName || ''}`;
  document.body.style.backgroundColor = pageBg;

  const rowsHtml = sections
    .map((sec) => {
      let valueHtml = '';

      if (sec.type === 'paragraphs') {
        const paras = String(sec.content || '')
          .split(/\n\s*\n/)
          .map((p) => p.trim())
          .filter(Boolean);
        valueHtml = paras.map((p) => `<p>${escapeHtml(p).replace(/\n/g, '<br/>')}</p>`).join('');
      } else if (sec.type === 'list') {
        const items = String(sec.content || '')
          .split('\n')
          .map((l) => l.trim())
          .filter(Boolean);
        valueHtml = `<ul class="about-list">${items.map((l) => `<li>${escapeHtml(l)}</li>`).join('')}</ul>`;
      } else if (sec.type === 'social-links') {
        valueHtml = `
          <div class="about-links">
            ${socials
              .map(
                (s) =>
                  `<a href="${escapeHtml(safeUrl(s.url))}" target="_blank" rel="noopener noreferrer">${escapeHtml(s.name)}</a>`
              )
              .join('')}
          </div>
        `;
      } else {
        valueHtml = `<p>${escapeHtml(sec.content || '').replace(/\n/g, '<br/>')}</p>`;
      }

      return `
        <div class="about-label">— ${escapeHtml(sec.label)}</div>
        <div class="about-value">${valueHtml}</div>
      `;
    })
    .join('');

  return `
    ${renderTopNav(false)}
    <main class="site-main about-page" style="background-color: ${escapeHtml(pageBg)};">
      <div class="about-card" style="background-color: ${escapeHtml(cardBg)};">
        <div class="about-grid">
          ${rowsHtml}
        </div>
      </div>
    </main>
    ${renderFooter(pageBg)}
  `;
}

function renderLightbox() {
  const item = lightboxState.items[lightboxState.index];
  const captionParts = [];
  if (item?.title && item?.showDetails) captionParts.push(item.title);
  if (item?.caption) captionParts.push(item.caption);
  const captionText = captionParts.join(' — ');

  return `
    <div class="lightbox ${lightboxState.open ? 'open' : ''}" id="lightbox" aria-hidden="${!lightboxState.open}" role="dialog" aria-label="Artwork viewer">
      <button type="button" class="lightbox-btn lightbox-close" id="lightboxClose" aria-label="Close lightbox">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
          <line x1="5" y1="5" x2="19" y2="19"></line>
          <line x1="19" y1="5" x2="5" y2="19"></line>
        </svg>
      </button>
      ${
        lightboxState.items.length > 1
          ? `
        <button type="button" class="lightbox-btn lightbox-prev" id="lightboxPrev" aria-label="Previous artwork">
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"></polyline></svg>
        </button>
        <button type="button" class="lightbox-btn lightbox-next" id="lightboxNext" aria-label="Next artwork">
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"></polyline></svg>
        </button>
      `
          : ''
      }
      <div class="lightbox-stage" id="lightboxStage">
        ${captionText ? `<div class="lightbox-caption-top">${escapeHtml(captionText)}</div>` : ''}
        ${item ? `<img class="lightbox-img" src="${escapeHtml(item.imageUrl)}" alt="${escapeHtml(item.title || 'Artwork')}" />` : ''}
      </div>
    </div>
  `;
}

function openLightbox(index) {
  if (!lightboxState.items.length) return;
  lightboxState.index = Math.max(0, Math.min(index, lightboxState.items.length - 1));
  lightboxState.open = true;
  document.body.style.overflow = 'hidden';
  render();
}

function closeLightbox(shouldRender = true) {
  if (!lightboxState.open) return;
  lightboxState.open = false;
  document.body.style.overflow = '';
  if (shouldRender) render();
}

function stepLightbox(delta) {
  if (!lightboxState.open || lightboxState.items.length < 2) return;
  const total = lightboxState.items.length;
  lightboxState.index = (lightboxState.index + delta + total) % total;
  render();
}

function render() {
  if (!portfolio) return;
  const path = window.location.pathname;

  let pageHtml = '';
  if (path === '/about') {
    lightboxState.items = [];
    pageHtml = renderAboutPage();
  } else if (path.startsWith('/work/')) {
    const slug = decodeURIComponent(path.slice('/work/'.length)).replace(/\/+$/, '');
    pageHtml = renderCollectionPage(slug);
  } else {
    lightboxState.items = [];
    pageHtml = renderHomePage();
  }

  appEl.innerHTML = pageHtml + renderNavOverlay() + renderLightbox();
  bindEvents();
}

function bindEvents() {
  appEl.querySelectorAll('a[data-nav="true"]').forEach((link) => {
    link.addEventListener('click', (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      navigate(link.getAttribute('href'));
    });
  });

  const openBtn = document.getElementById('openMenuBtn');
  const closeBtn = document.getElementById('closeMenuBtn');
  if (openBtn) {
    openBtn.addEventListener('click', () => {
      menuOpen = true;
      document.body.style.overflow = 'hidden';
      render();
    });
  }
  if (closeBtn) {
    closeBtn.addEventListener('click', () => {
      menuOpen = false;
      document.body.style.overflow = '';
      render();
    });
  }

  appEl.querySelectorAll('[data-lightbox-index]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.getAttribute('data-lightbox-index'));
      openLightbox(idx);
    });
  });

  const lbClose = document.getElementById('lightboxClose');
  const lbPrev = document.getElementById('lightboxPrev');
  const lbNext = document.getElementById('lightboxNext');
  const lbStage = document.getElementById('lightboxStage');

  if (lbClose) lbClose.addEventListener('click', () => closeLightbox(true));
  if (lbPrev) lbPrev.addEventListener('click', (e) => { e.stopPropagation(); stepLightbox(-1); });
  if (lbNext) lbNext.addEventListener('click', (e) => { e.stopPropagation(); stepLightbox(1); });
  if (lbStage) {
    lbStage.addEventListener('click', () => closeLightbox(true));
  }
}

window.addEventListener('popstate', () => {
  menuOpen = false;
  closeLightbox(false);
  render();
});

window.addEventListener('keydown', (e) => {
  if (lightboxState.open) {
    if (e.key === 'Escape') closeLightbox(true);
    if (e.key === 'ArrowRight') stepLightbox(1);
    if (e.key === 'ArrowLeft') stepLightbox(-1);
    return;
  }
  if (menuOpen && e.key === 'Escape') {
    menuOpen = false;
    document.body.style.overflow = '';
    render();
  }
});

// Real-time sync when Admin Panel saves changes in another tab
if ('BroadcastChannel' in window) {
  const channel = new BroadcastChannel('portfolio-sync');
  channel.addEventListener('message', (event) => {
    if (event.data?.type === 'portfolio-updated') {
      loadPortfolio(true);
    }
  });
}

window.addEventListener('storage', (e) => {
  if (e.key === 'portfolio-updated-at') {
    loadPortfolio(true);
  }
});

window.addEventListener('focus', () => {
  loadPortfolio(true);
});

loadPortfolio();
