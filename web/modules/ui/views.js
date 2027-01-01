'use strict';

window.meowModules.createUiViews = function createUiViews(mw) {
  function renderCurrentView() {
    if(mw.state.view!=='rewards')mw.state.hooks.exitRewardsPage?.();
    if(!['profile','member'].includes(mw.state.view)){
      document.querySelectorAll('.titlebar .pv-nav,.titlebar .profile-edit').forEach(n=>n.remove());
    }
    if(document.querySelector('#queue-drawer .pv-drawer[open]')&&
       !(mw.state.view==='profile'&&document.querySelector('#queue-drawer .profile-editor')))mw.state.hooks.closeDrawer();
    if (mw.state.view!=='rooms'&&mw.state.view!=='member') mw.state.hooks.exitRoomsPage?.();
    if (mw.state.hooks.renderView && mw.state.hooks.renderView(mw.state.view)) {
      if (mw.state.hooks.afterRender) mw.state.hooks.afterRender(mw.state.view, mw.view);
      mw.paintRanges(mw.view);
      mw.syncCurrentRow();
      return;
    }
    if(mw.state.view==='rewards')mw.state.hooks.renderRewardsPage(mw.view);
    else if (mw.state.view === 'rooms') mw.state.hooks.renderRoomsPage?.(mw.view);
    else if (mw.state.view === 'home') mw.renderHome();
    else if (mw.state.view === 'search') mw.renderSearch();
    else if (mw.state.view === 'likes') mw.renderLikes();
    else if (mw.state.view === 'downloads') mw.renderDownloads();
    else if (mw.state.view === 'settings') mw.renderSettings();
    if (mw.state.hooks.afterRender) mw.state.hooks.afterRender(mw.state.view, mw.view);
    mw.paintRanges(mw.view);
    mw.syncCurrentRow();
  }

  return { renderCurrentView };
};
