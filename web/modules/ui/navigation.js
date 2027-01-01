'use strict';

window.meowModules.createUiNavigation = function createUiNavigation(mw) {
  function setActiveNav(viewName) {
    if (mw.state.view !== 'search') clearTimeout(mw.state.searchTimer);
    mw.state.hooks.desktopRoute();
    mw.$$('.nav-item').forEach((item) => item.classList.toggle('is-active', item.dataset.view === viewName));
  }

  function switchView(viewName) {
    if(viewName==='queue')return mw.state.hooks.toggleQueue?.();
    // Повторное нажатие на активный пункт не перерисовывает страницу.
    if (viewName !== mw.state.view) mw.state.catalogVisible = 300;
    if (viewName === 'settings') mw.state.settingsPage = '';
    else if (viewName === 'library' && mw.state.view==='library') mw.state.libraryLoaded = false;
    else if (mw.state.view === viewName && mw.view.children.length) return;
    const changed = mw.state.view !== viewName;
    mw.state.view = viewName;
    setActiveNav(viewName);
    document.body.classList.toggle('is-home-view', viewName === 'home');
    if (viewName !== 'home') mw.view.classList.remove('is-scroll-locked');
    mw.renderCurrentView();
    if(changed&&['profile','member'].includes(viewName)){
      clearTimeout(mw.state.viewEnterTimer);
      mw.view.classList.remove('view-enter');
    }else if (changed) {
      // Coalesce rapid tab changes without forcing layout of the new track list.
      mw.view.classList.add('view-enter');
      clearTimeout(mw.state.viewEnterTimer);
      mw.state.viewEnterTimer = setTimeout(() => mw.view.classList.remove('view-enter'), 320);
    }
    if (viewName === 'likes' && (mw.state.authed || mw.state.guest) && !mw.state.likes.length) mw.loadLikes();
    if (viewName === 'downloads') mw.refreshDownloads();
  }

  return { setActiveNav, switchView };
};
