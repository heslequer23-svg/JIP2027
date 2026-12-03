/**
 * ============================================================================
 * SISTEMA JIP 2027 — RBAC (3 NÍVEIS), SESSÃO, SHELL DE NAVEGAÇÃO E AUDITORIA
 * ============================================================================
 * Uso exclusivo da comissão organizadora, professores, mesários e arbitragem.
 * Níveis:
 *  - master  : Administrador Master (acesso total, exclusão, retificação, auditoria, backup/reset)
 *  - coord   : Coordenador / Mesário (gestão de turmas, inscrições, calendário drag-and-drop, chaves, suspensões, boletins P+)
 *  - arbitro : Árbitro / Anotador (acesso estrito ao Painel do Árbitro + consulta do hub/telão)
 */
(function (window) {
  'use strict';

  const SESSION_KEY = 'jip2027_session_v1';

  const ACCESS_CATEGORIES = [
    {
      id: 'hub_consulta',
      icon: '🏠',
      label: 'Início, Súmulas, Regulamento & Telão',
      desc: 'Hub operacional, regulamento oficial completo, súmulas A4 e Modo Telão',
      perms: ['view_hub', 'view_sumulas', 'view_telao']
    },
    {
      id: 'times',
      icon: '👥',
      label: 'Times & Elencos',
      desc: 'Consultar e editar elencos das 19 turmas',
      perms: ['view_times', 'edit_times']
    },
    {
      id: 'calendario',
      icon: '🗓️',
      label: 'Calendário & Quadras',
      desc: 'Visualizar grade semanal e remanejar jogos arrastar/soltar',
      perms: ['view_calendario', 'schedule_drag']
    },
    {
      id: 'chaveamento',
      icon: '🏆',
      label: 'Chaveamento & Placares',
      desc: 'Gerir 16 competições, grupos, Art. 13º e placar rápido',
      perms: ['view_chaveamento', 'edit_brackets']
    },
    {
      id: 'classificacao',
      icon: '🥇',
      label: 'Classificação & Gincana',
      desc: 'Ranking geral, Gincana Solidária, pódios e boletim P+',
      perms: ['view_classificacao', 'edit_gincana', 'export_boletim']
    },
    {
      id: 'arbitragem',
      icon: '⏱️',
      label: 'Painel do Árbitro (Quadra)',
      desc: 'Checklist pré-jogo, cronômetro, placar, cartões e assinaturas',
      perms: ['view_painel', 'referee_assigned', 'referee_all']
    },
    {
      id: 'inscricoes',
      icon: '📥',
      label: 'Inscrições & Planilha',
      desc: 'Cadastro manual e importação/exportação em lote via planilha (Excel/CSV)',
      perms: ['view_inscricoes', 'manage_json']
    },
    {
      id: 'sala_vidro',
      icon: '🏢',
      label: 'Sala de Vidro (Esportes, Locais & Arbitragem)',
      desc: 'Criar esportes, modalidades e locais, remanejar arenas e convocar arbitragem',
      perms: ['view_sala_vidro', 'manage_catalog', 'relocate_venues', 'assign_referees']
    },
    {
      id: 'administracao',
      icon: '🛡️',
      label: 'Admin Master & Auditoria',
      desc: 'Backups, reset, exclusões, retificação de súmulas e contas RBAC',
      perms: ['view_admin', 'manage_backup', 'delete_records', 'rectify_sumula']
    }
  ];

  const ROLE_PRESETS = {
    master: {
      label: 'Administrador Master',
      categories: ['hub_consulta', 'times', 'calendario', 'chaveamento', 'classificacao', 'arbitragem', 'inscricoes', 'sala_vidro', 'administracao']
    },
    coord: {
      label: 'Coordenador / Mesário',
      categories: ['hub_consulta', 'times', 'calendario', 'chaveamento', 'classificacao', 'arbitragem', 'inscricoes', 'sala_vidro']
    },
    arbitro: {
      label: 'Árbitro / Anotador',
      categories: ['hub_consulta', 'arbitragem']
    }
  };

  function getUserCategories(user) {
    if (!user) return [];
    if (Array.isArray(user.categories) && user.categories.length > 0) {
      return user.categories;
    }
    const preset = ROLE_PRESETS[user.role];
    return preset ? [...preset.categories] : [];
  }

  function resolveUserPermissions(user) {
    const cats = getUserCategories(user);
    const permSet = new Set();
    ACCESS_CATEGORIES.forEach((cat) => {
      if (cats.includes(cat.id)) {
        cat.perms.forEach((p) => permSet.add(p));
      }
    });
    return Array.from(permSet);
  }

  const NAV_ITEMS = [
    { href: 'index.html', label: 'Início', perm: 'view_hub' },
    { href: 'times.html', label: 'Times', perm: 'view_times' },
    { href: 'calendario.html', label: 'Calendário', perm: 'view_calendario' },
    { href: 'chaveamento.html', label: 'Chaveamento', perm: 'view_chaveamento' },
    { href: 'classificacao.html', label: 'Classificação', perm: 'view_classificacao' },
    { href: 'sumulas.html', label: 'Súmulas', perm: 'view_sumulas' },
    { href: 'painel.html', label: 'Painel Árbitro', perm: 'view_painel' },
    { href: 'regulamento.html', label: 'Regulamento', perm: 'view_hub' },
    { href: 'inscricoes.html', label: 'Inscrições', perm: 'view_inscricoes' },
    { href: 'sala-de-vidro.html', label: 'Sala de Vidro', perm: 'view_sala_vidro' },
    { href: 'admin.html', label: 'Admin', perm: 'view_admin' },
    { href: 'telao.html', label: 'Telão', perm: 'view_telao', target: '_blank' }
  ];

  function getSession() {
    try {
      const raw = sessionStorage.getItem(SESSION_KEY) || localStorage.getItem(SESSION_KEY);
      if (raw) {
        const sess = JSON.parse(raw);
        const state = window.JIPDB && window.JIPDB.getState ? window.JIPDB.getState() : null;
        if (state && Array.isArray(state.users)) {
          const live = state.users.find((u) => u.id === sess.id || u.email.toLowerCase() === String(sess.email || '').toLowerCase());
          if (live) {
            return {
              id: live.id,
              name: live.name,
              email: live.email,
              role: live.role,
              roleLabel: live.roleLabel,
              categories: getUserCategories(live)
            };
          }
        }
        return sess;
      }
    } catch (_) {}
    return null;
  }

  function setSession(user) {
    const clean = {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      roleLabel: user.roleLabel,
      categories: getUserCategories(user)
    };
    localStorage.setItem(SESSION_KEY, JSON.stringify(clean));
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(clean));
    return clean;
  }

  function logout() {
    localStorage.removeItem(SESSION_KEY);
    sessionStorage.removeItem(SESSION_KEY);
    window.location.reload();
  }

  function can(permission) {
    const sess = getSession();
    if (!sess) return false;
    const list = resolveUserPermissions(sess);
    return list.includes(permission);
  }

  function canManageAllMatches(user) {
    const u = user || getSession();
    if (!u) return false;
    const perms = resolveUserPermissions(u);
    return perms.includes('view_admin') || perms.includes('view_sala_vidro') || perms.includes('edit_brackets');
  }

  function isMatchAssignedToUser(match, user) {
    const u = user || getSession();
    if (!match || !u) return false;
    if (match.refereeId) {
      return match.refereeId === u.id;
    }
    if (match.refereeEmail) {
      return String(match.refereeEmail).toLowerCase() === String(u.email || '').toLowerCase();
    }
    if (match.referee && u.name) {
      const norm = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
      return norm(match.referee) === norm(u.name);
    }
    return false;
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function toast(message, type = 'info') {
    let container = document.getElementById('jip-toasts');
    if (!container) {
      container = document.createElement('div');
      container.id = 'jip-toasts';
      container.className = 'toast-container';
      document.body.appendChild(container);
    }
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = message;
    container.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.25s';
      setTimeout(() => el.remove(), 260);
    }, 3400);
  }

  function registerSW() {
    if ('serviceWorker' in navigator && (window.location.protocol === 'http:' || window.location.protocol === 'https:')) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
  }

  function renderLoginModal(forceOpen = false) {
    let backdrop = document.getElementById('jip-login-modal');
    if (!backdrop) {
      backdrop = document.createElement('div');
      backdrop.id = 'jip-login-modal';
      backdrop.className = 'modal-backdrop';
      backdrop.innerHTML = `
        <div class="modal modal-sm" role="dialog" aria-modal="true" aria-label="Acesso Restrito Comissão JIP 2027">
          <div class="modal-header">
            <div class="flex-row">
              <img src="./assets/icon.svg" alt="JIP 2027" style="width:32px;height:32px;border-radius:8px;">
              <div>
                <h3 style="margin:0;">Acesso Restrito — JIP 2027</h3>
                <div style="font-size:0.74rem;color:#93C5FD;">Exclusivo Comissão Organizadora, Mesários e Arbitragem</div>
              </div>
            </div>
            <button type="button" class="btn btn-sm btn-outline" id="btnCloseLogin" style="background:rgba(255,255,255,0.12);color:#fff;border-color:rgba(255,255,255,0.25);">✕</button>
          </div>
          <div class="modal-body">
            <div class="alert alert-info" style="font-size:0.8rem;margin-bottom:0.9rem;">
              🔒 Sistema operacional interno (sem cadastro público de alunos). Autentique-se com seu perfil RBAC.
            </div>
            <form id="jipLoginForm">
              <div class="field mb-2">
                <label for="loginEmail">E-mail Institucional</label>
                <input class="input" id="loginEmail" type="email" required placeholder="ex: master@poliedro.com">
              </div>
              <div class="field mb-2">
                <label for="loginPass">Senha Operacional</label>
                <input class="input" id="loginPass" type="password" required placeholder="••••••••">
              </div>
              <div id="loginError" class="alert alert-danger" style="display:none;padding:0.55rem 0.75rem;font-size:0.82rem;"></div>
              <button type="submit" class="btn btn-primary btn-lg" style="width:100%;">Entrar no Sistema</button>
            </form>

            <div class="mt-2" style="border-top:1px solid var(--border);padding-top:0.85rem;">
              <div style="font-size:0.74rem;font-weight:800;text-transform:uppercase;color:var(--text-muted);margin-bottom:0.5rem;">
                Acesso Rápido de Demonstração (3 Níveis RBAC)
              </div>
              <div class="flex-row" style="gap:0.45rem;">
                <button type="button" class="btn btn-sm btn-warning" data-quick-login="master@poliedro.com|jip2027">👑 Master</button>
                <button type="button" class="btn btn-sm btn-cyan" data-quick-login="coord@poliedro.com|mesa2027">📋 Coordenador</button>
                <button type="button" class="btn btn-sm btn-success" data-quick-login="arbitro@poliedro.com|quadra2027">⚽ Árbitro</button>
              </div>
              <div style="font-size:0.72rem;color:var(--text-light);margin-top:0.45rem;">
                Master: <code>master@poliedro.com</code> / <code>jip2027</code> • Coord: <code>coord@poliedro.com</code> / <code>mesa2027</code> • Árbitro: <code>arbitro@poliedro.com</code> / <code>quadra2027</code>
              </div>
            </div>
          </div>
        </div>
      `;
      document.body.appendChild(backdrop);

      const closeBtn = backdrop.querySelector('#btnCloseLogin');
      closeBtn.addEventListener('click', () => {
        if (getSession()) backdrop.classList.remove('open');
      });

      backdrop.querySelectorAll('[data-quick-login]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const [email, pass] = btn.getAttribute('data-quick-login').split('|');
          backdrop.querySelector('#loginEmail').value = email;
          backdrop.querySelector('#loginPass').value = pass;
          backdrop.querySelector('#jipLoginForm').requestSubmit();
        });
      });

      backdrop.querySelector('#jipLoginForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const email = backdrop.querySelector('#loginEmail').value.trim().toLowerCase();
        const pass = backdrop.querySelector('#loginPass').value.trim();
        const errBox = backdrop.querySelector('#loginError');
        const state = window.JIPDB.getState();
        const user = (state.users || []).find(
          (u) => u.email.toLowerCase() === email && u.pass === pass
        );
        if (!user) {
          errBox.textContent = 'Credenciais inválidas. Verifique e-mail e senha institucional.';
          errBox.style.display = 'block';
          return;
        }
        errBox.style.display = 'none';
        setSession(user);
        await window.JIPDB.addAuditLog(user.name, user.role, 'LOGIN', `Acesso autenticado como ${user.roleLabel}.`);
        backdrop.classList.remove('open');
        window.location.reload();
      });
    }

    const closeBtn = backdrop.querySelector('#btnCloseLogin');
    closeBtn.style.display = getSession() ? 'inline-flex' : 'none';
    if (forceOpen) backdrop.classList.add('open');
  }

  function renderTopbar(activePage) {
    const headerHost = document.getElementById('jip-topbar');
    if (!headerHost) return;
    const sess = getSession();
    const roleClass = sess ? `role-${sess.role}` : 'role-coord';

    const linksHtml = NAV_ITEMS.map((item) => {
      const allowed = !sess || can(item.perm);
      const active = activePage === item.href ? 'active' : '';
      const locked = !allowed ? 'locked' : '';
      const target = item.target ? `target="${item.target}"` : '';
      const href = allowed ? item.href : '#';
      const title = allowed ? item.label : 'Acesso restrito para o seu perfil RBAC';
      return `<a class="nav-link ${active} ${locked}" href="${href}" ${target} title="${title}" ${!allowed ? 'data-locked="1"' : ''}>${item.label}</a>`;
    }).join('');

    headerHost.innerHTML = `
      <header class="topbar no-print">
        <div class="topbar-inner">
          <a href="index.html" class="brand">
            <img src="./assets/icon.svg" alt="Logo JIP 2027">
            <div>
              <div class="brand-title">SISTEMA JIP 2027</div>
              <div class="brand-sub">Colégio Poliedro • 6º ao 9º Ano</div>
            </div>
          </a>

          <nav class="nav-links" aria-label="Navegação Principal">
            ${linksHtml}
          </nav>

          <div class="topbar-meta">
            <div class="sync-pill" data-sync-indicator>
              <span class="sync-dot"></span>
              <span data-sync-text>Offline-First</span>
            </div>
            <button type="button" class="user-pill" id="btnUserSwitch" title="Trocar perfil RBAC ou sair">
              <span class="role-badge ${roleClass}">${sess ? escapeHtml(sess.role) : 'login'}</span>
              <span>${sess ? escapeHtml(sess.name.split(' ')[0]) : 'Entrar'}</span>
            </button>
          </div>
        </div>
      </header>
    `;

    headerHost.querySelectorAll('[data-locked="1"]').forEach((a) => {
      a.addEventListener('click', (e) => {
        e.preventDefault();
        toast('Acesso restrito: este módulo não está liberado para o perfil atual.', 'warn');
      });
    });

    const userBtn = document.getElementById('btnUserSwitch');
    if (userBtn) {
      userBtn.addEventListener('click', () => renderLoginModal(true));
    }
  }

  /**
   * Inicializa a página: carrega IndexedDB, valida sessão RBAC e permissão da tela.
   */
  async function bootPage({ pageFile, requiredPerm, skipAuth = false }) {
    registerSW();
    await window.JIPDB.init();

    if (skipAuth) {
      return { state: window.JIPDB.getState(), user: getSession(), allowed: true };
    }

    let sess = getSession();
    renderTopbar(pageFile);

    if (!sess) {
      renderLoginModal(true);
      return { state: window.JIPDB.getState(), user: null, allowed: false };
    }

    if (requiredPerm && !can(requiredPerm)) {
      const main = document.querySelector('main.container') || document.body;
      main.innerHTML = `
        <div class="card" style="max-width:620px;margin:3rem auto;text-align:center;padding:2.25rem;">
          <div style="font-size:2.8rem;margin-bottom:0.5rem;">🛡️</div>
          <h2 style="margin:0;color:var(--navy-900);">Acesso Restrito pelo Controle RBAC</h2>
          <p class="text-muted" style="margin:0.75rem 0 1.4rem;">
            Seu perfil atual (<strong>${escapeHtml(sess.roleLabel)}</strong>) não tem permissão para acessar esta tela.
            ${sess.role === 'arbitro' ? 'Árbitros possuem acesso dedicado ao Painel do Árbitro em quadra.' : 'Solicite ao Administrador Master caso precise elevar privilégios.'}
          </p>
          <div class="flex-row" style="justify-content:center;">
            <a href="${sess.role === 'arbitro' ? 'painel.html' : 'index.html'}" class="btn btn-primary">
              ${sess.role === 'arbitro' ? 'Ir para Painel do Árbitro' : 'Voltar ao Início'}
            </a>
            <button type="button" class="btn btn-outline" id="btnSwitchAccountDenied">Trocar Perfil RBAC</button>
          </div>
        </div>
      `;
      const btn = document.getElementById('btnSwitchAccountDenied');
      if (btn) btn.addEventListener('click', () => renderLoginModal(true));
      return { state: window.JIPDB.getState(), user: sess, allowed: false };
    }

    return { state: window.JIPDB.getState(), user: sess, allowed: true };
  }

  function downloadFile(filename, content, mime = 'application/json;charset=utf-8') {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      URL.revokeObjectURL(url);
      a.remove();
    }, 100);
  }

  window.JIPAuth = {
    ACCESS_CATEGORIES,
    ROLE_PRESETS,
    getUserCategories,
    resolveUserPermissions,
    getSession,
    setSession,
    logout,
    can,
    canManageAllMatches,
    isMatchAssignedToUser,
    escapeHtml,
    toast,
    bootPage,
    renderLoginModal,
    renderTopbar,
    downloadFile
  };
})(window);
