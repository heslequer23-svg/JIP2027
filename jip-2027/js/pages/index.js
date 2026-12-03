/**
 * Tela 1: Página Inicial / Hub de Acesso (index.html)
 */
(async function () {
  'use strict';

  const boot = await window.JIPAuth.bootPage({ pageFile: 'index.html', requiredPerm: 'view_hub' });
  if (!boot.allowed) return;

  const { escapeHtml, can, canManageAllMatches, isMatchAssignedToUser } = window.JIPAuth;

  const TILES = [
    { href: 'painel.html', icon: '⏱️', name: 'Painel do Árbitro', desc: 'Súmula digital Touch-First, checklist pré-jogo, cronômetro, cartões (Azul 2 min) e assinaturas.', perm: 'view_painel', tag: 'Operação de Quadra', featured: true },
    { href: 'telao.html', icon: '📺', name: 'Modo Telão', desc: 'Placar em tela cheia para projetores e arenas com temas por esporte e alertas Web Audio.', perm: 'view_telao', tag: 'Tempo Real', target: '_blank', featured: true },
    { href: 'times.html', icon: '👥', name: 'Central de Times & Alunos', desc: 'Consulta de elencos por turma (6º A ao 9º E), gênero, camisetas e modalidades inscritas.', perm: 'view_times', tag: '19 Turmas' },
    { href: 'calendario.html', icon: '🗓️', name: 'Calendário Semanal', desc: 'Grade horária 08:00–15:00 por quadra/arena com remanejamento arrastar e soltar.', perm: 'view_calendario', tag: '14 a 17/Set' },
    { href: 'chaveamento.html', icon: '🏆', name: 'Chaveamento Automático', desc: '16 competições, fase de grupos e cruzamento olímpico 6º/7º e 8º/9º (Art. 13º).', perm: 'view_chaveamento', tag: 'Art. 13º' },
    { href: 'classificacao.html', icon: '🥇', name: 'Classificação Geral', desc: 'Quadro geral de pontos, medalhas (5/3/2/1), Gincana Solidária e boletim P+.', perm: 'view_classificacao', tag: 'Ranking + Gincana' },
    { href: 'sumulas.html', icon: '📄', name: 'Súmulas Oficiais', desc: 'Arquivo de partidas finalizadas, visualizador em 7 abas e impressão A4 em folha única.', perm: 'view_sumulas', tag: 'Impressão A4' },
    { href: 'regulamento.html', icon: '📖', name: 'Regulamento Oficial', desc: 'Texto completo dos 158 artigos com filtro por modalidade, ficha rápida de quadra e busca offline.', perm: 'view_hub', tag: 'Arts. 1º–158º' },
    { href: 'inscricoes.html', icon: '📥', name: 'Inscrições & Planilha', desc: 'Cadastro manual de atletas e importação/exportação em lote via Excel / CSV.', perm: 'view_inscricoes', tag: 'Planilha / Lote' },
    { href: 'sala-de-vidro.html', icon: '🏢', name: 'Sala de Vidro', desc: 'Criar novos esportes, modalidades e locais + remanejar arenas em caso de imprevistos.', perm: 'view_sala_vidro', tag: 'Contingência & Catálogo' },
    { href: 'admin.html', icon: '🛡️', name: 'Área Administrativa', desc: 'Suspensões, contas RBAC, auditoria de partidas, backups JSON e reset controlado.', perm: 'view_admin', tag: 'Master' }
  ];

  function render() {
    const state = window.JIPDB.getState();
    const user = window.JIPAuth.getSession();
    const matches = state.matches || [];
    const liveCount = matches.filter((m) => m.status === 'ao_vivo').length;
    const doneCount = matches.filter((m) => m.status === 'finalizada').length;
    const athletesCount = (state.athletes || []).length;
    const sportsCount = (window.JIPRules.MODALIDADES || []).length;
    const compsCount = (window.JIPRules.COMPETICOES_16 || []).length;
    const venuesCount = (window.JIPRules.VENUES || []).length;

    document.getElementById('rbacWelcome').textContent = user
      ? `Logado como ${user.name} (${user.roleLabel})`
      : '';

    document.getElementById('hubKpis').innerHTML = `
      <div class="kpi-card navy">
        <div class="kpi-label">Turmas Participantes</div>
        <div class="kpi-value">19 Turmas</div>
        <div class="kpi-foot">6º A–D • 7º A–E • 8º A–E • 9º A–E (${athletesCount} atletas)</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Esportes &amp; Modalidades</div>
        <div class="kpi-value">${sportsCount} Esportes</div>
        <div class="kpi-foot">${compsCount} modalidades ativas + Gincana Solidária</div>
      </div>
      <div class="kpi-card gold">
        <div class="kpi-label">Período Oficial do Evento</div>
        <div class="kpi-value" style="font-size:1.5rem;">14 a 17 de Setembro</div>
        <div class="kpi-foot">Terça a Sexta • 08:00 às 15:00 • ${venuesCount} Arenas</div>
      </div>
      <div class="kpi-card ${liveCount > 0 ? 'crimson' : 'emerald'}">
        <div class="kpi-label">Status das Partidas</div>
        <div class="kpi-value">${liveCount} Ao Vivo</div>
        <div class="kpi-foot">${doneCount} finalizadas de ${matches.length} programadas</div>
      </div>
    `;

    document.getElementById('hubQuickGrid').innerHTML = TILES.map((t) => {
      const allowed = can(t.perm);
      return `
        <a class="hub-tile ${t.featured ? 'featured' : ''}" href="${allowed ? t.href : '#'}" ${t.target && allowed ? `target="${t.target}"` : ''} style="${allowed ? '' : 'opacity:0.48;pointer-events:none;'}">
          <div class="flex-between">
            <div class="hub-icon">${t.icon}</div>
            <span class="hub-tag" style="${t.featured ? 'background:rgba(255,255,255,0.18);color:#fff;' : ''}">${allowed ? t.tag : '🔒 Restrito'}</span>
          </div>
          <div class="hub-name">${escapeHtml(t.name)}</div>
          <div class="hub-desc">${escapeHtml(t.desc)}</div>
        </a>
      `;
    }).join('');

    renderFeed();
  }

  function renderFeed() {
    const state = window.JIPDB.getState();
    const dayFilter = document.getElementById('feedDayFilter').value;
    const statusFilter = document.getElementById('feedStatusFilter').value;

    let list = [...(state.matches || [])];
    if (dayFilter !== 'all') list = list.filter((m) => m.day === dayFilter);
    if (statusFilter !== 'all') list = list.filter((m) => m.status === statusFilter);

    // Prioriza Ao Vivo -> Agendadas -> Finalizadas
    const order = { ao_vivo: 0, agendada: 1, finalizada: 2 };
    list.sort((a, b) => (order[a.status] ?? 9) - (order[b.status] ?? 9) || `${a.day}${a.time}`.localeCompare(`${b.day}${b.time}`));

    const container = document.getElementById('hubMatchFeed');
    if (!list.length) {
      container.innerHTML = `<div class="alert alert-info" style="grid-column:1/-1;">Nenhuma partida encontrada para os filtros selecionados.</div>`;
      return;
    }

    container.innerHTML = list.slice(0, 12).map((m) => {
      const badge = m.status === 'ao_vivo'
        ? '<span class="chip chip-live">● AO VIVO</span>'
        : m.status === 'finalizada'
          ? '<span class="chip chip-done">✓ Finalizada</span>'
          : '<span class="chip chip-sched">🕒 Agendada</span>';

      const dayObj = window.JIPRules.EVENT_DAYS.find((d) => d.key === m.day);
      const dayLbl = dayObj ? dayObj.label : m.day;
      const curUser = window.JIPAuth.getSession();
      const canRefThisMatch = canManageAllMatches(curUser) || isMatchAssignedToUser(m, curUser);

      return `
        <article class="match-card ${m.status === 'ao_vivo' ? 'live' : ''}">
          <div class="match-card-top">
            <span><strong>${escapeHtml(m.modality)}</strong> • ${escapeHtml(m.phase)}</span>
            ${badge}
          </div>
          <div class="match-versus">
            <div class="team-side">${escapeHtml(m.teamA)}</div>
            <div class="score-pill">${m.scoreA} × ${m.scoreB}</div>
            <div class="team-side right">${escapeHtml(m.teamB)}</div>
          </div>
          <div class="match-card-top">
            <span>📍 ${escapeHtml(m.venue)} • ${escapeHtml(dayLbl)} ${escapeHtml(m.time)}</span>
            <span class="text-mono">${escapeHtml(m.id)}</span>
          </div>
          <div class="flex-row" style="margin-top:0.2rem;">
            ${m.status !== 'finalizada'
              ? (canRefThisMatch
                ? `<a href="painel.html?match=${encodeURIComponent(m.id)}" class="btn btn-sm btn-primary" style="flex:1;">⏱️ Arbitrar Jogo</a>`
                : `<span class="chip" style="flex:1;justify-content:center;" title="Somente o árbitro convocado pela Sala de Vidro pode abrir esta partida">🔒 Árbitro: ${escapeHtml(m.referee || 'A definir')}</span>`)
              : `<a href="sumulas.html?match=${encodeURIComponent(m.id)}" class="btn btn-sm btn-outline" style="flex:1;">📄 Ver Súmula</a>`}
            ${m.status === 'ao_vivo'
              ? `<a href="telao.html?match=${encodeURIComponent(m.id)}" target="_blank" class="btn btn-sm btn-cyan">📺 Telão</a>`
              : ''}
          </div>
        </article>
      `;
    }).join('');
  }

  document.getElementById('feedDayFilter').addEventListener('change', renderFeed);
  document.getElementById('feedStatusFilter').addEventListener('change', renderFeed);

  window.JIPDB.subscribe(() => render());
  render();
})();
