(function () {
  'use strict';
  const config = {
  "apiKey": "AIzaSyB0Vb_lXfyMy44E29dRjZlihygq9AUPjXw",
  "authDomain": "pointbreak-426d2.firebaseapp.com",
  "databaseURL": "https://pointbreak-426d2-default-rtdb.firebaseio.com",
  "projectId": "pointbreak-426d2",
  "storageBucket": "pointbreak-426d2.firebasestorage.app",
  "messagingSenderId": "1057881922750",
  "appId": "1:1057881922750:web:ca0d7412a40c4f706d52ef"
};
  const staff = document.documentElement.dataset.pbGate === 'locked';
  const sdk = window.firebase;
  let app, auth, database, initialUser;
  let mayManage = false;
  const listeners = [];

  if (sdk && sdk.auth && sdk.database) {
    app = staff
      ? (sdk.apps.find(candidate => candidate.name === '[DEFAULT]') || sdk.initializeApp(config))
      : (sdk.apps.find(candidate => candidate.name === 'pointbreak-cliente') || sdk.initializeApp(config, 'pointbreak-cliente'));
    auth = app.auth();
    database = app.database();
    if (!staff) initialUser = new Promise((resolve, reject) => {
      const unsubscribe = auth.onAuthStateChanged(user => {
        unsubscribe();
        resolve(user);
      }, reject);
    });
  }

  async function enviarPedido(pedido) {
    if (!auth) throw new Error('Firebase indisponível');
    if (staff && !mayManage) throw new Error('Acesso restrito ao administrador');
    if (!staff) {
      await initialUser;
      if (!auth.currentUser) await auth.signInAnonymously();
      if (!auth.currentUser || !auth.currentUser.isAnonymous) throw new Error('Sessão de cliente indisponível');
    }
    const ref = database.ref('pedidos').push();
    await ref.set({ ...pedido, uid: ref.key, timestamp: sdk.database.ServerValue.TIMESTAMP });
    return ref.key;
  }

  function quandoAdmin(callback) {
    if (mayManage) callback();
    else listeners.push(callback);
  }

  async function sair() {
    if (auth) await auth.signOut();
  }

  function prepararAcesso() {
    const form = document.getElementById('pb-login-form');
    const email = document.getElementById('pb-email');
    const senha = document.getElementById('pb-password');
    const submit = document.getElementById('pb-login-submit');
    const message = document.getElementById('pb-login-status');
    const verify = document.getElementById('pb-verify-email');
    let sessionVersion = 0;
    let roleRef = null;
    let busy = false;

    function trancar() {
      const wasOpen = mayManage;
      mayManage = false;
      document.documentElement.dataset.pbGate = 'locked';
      if (wasOpen) window.location.reload();
    }

    if (!auth) {
      message.textContent = 'Serviço de autenticação indisponível. Recarregue a página.';
      return;
    }

    submit.disabled = false;
    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (busy) return;
      busy = true;
      submit.disabled = true;
      message.textContent = 'Verificando acesso…';
      try {
        await auth.signInWithEmailAndPassword(email.value.trim(), senha.value);
        senha.value = '';
      } catch (error) {
        const messages = {
          'auth/network-request-failed': 'Sem conexão com o Firebase. Tente novamente.',
          'auth/invalid-api-key': 'A chave da configuração do Firebase foi recusada.',
          'auth/app-not-authorized': 'O Firebase recusou o acesso deste aplicativo.',
          'auth/unauthorized-domain': 'O Firebase recusou o domínio deste site.',
          'auth/operation-not-allowed': 'O login por e-mail e senha não está habilitado neste projeto.',
          'auth/too-many-requests': 'Muitas tentativas. Aguarde antes de tentar novamente.',
          'auth/user-disabled': 'Esta conta está desativada no Firebase.'
        };
        const code = typeof error.code === 'string' && /^auth\/[a-z-]+$/.test(error.code) ? error.code : '';
        message.textContent = (messages[code] || 'Não foi possível entrar. Confira o e-mail e a senha do Firebase.')
          + (code ? ' (' + code + ')' : '');
      } finally {
        busy = false;
        submit.disabled = false;
      }
    });

    verify.addEventListener('click', async () => {
      const user = auth.currentUser;
      if (!user || user.emailVerified || verify.disabled) return;
      verify.disabled = true;
      try {
        await user.sendEmailVerification();
        if (auth.currentUser?.uid === user.uid) {
          message.textContent = 'Link enviado. Abra o e-mail e recarregue esta página depois de verificar.';
        }
      } catch (error) {
        if (auth.currentUser?.uid === user.uid) {
          message.textContent = 'Não foi possível enviar o link. Confira a caixa de entrada ou tente novamente mais tarde.';
        }
      } finally {
        verify.disabled = false;
      }
    });

    auth.onAuthStateChanged(async user => {
      const version = ++sessionVersion;
      verify.hidden = true;
      if (roleRef) {
        roleRef.off();
        roleRef = null;
      }
      if (!user) {
        trancar();
        if (!busy) message.textContent = '';
        return;
      }

      const uid = user.uid;
      const isCurrent = () => sessionVersion === version && auth.currentUser?.uid === uid;
      try {
        if (!user.emailVerified) await user.reload();
        if (!isCurrent()) return;
        if (!user.emailVerified) {
          verify.hidden = false;
          message.textContent = 'Verifique o e-mail desta conta para entrar.';
          return;
        }
        await user.getIdToken(true);
      } catch (error) {
        if (isCurrent()) message.textContent = 'Não foi possível confirmar a sessão. Recarregue a página.';
        return;
      }
      if (!isCurrent()) return;
      roleRef = database.ref('_acessoAdmin');
      roleRef.on('value', () => {
        if (auth.currentUser?.uid !== uid) return;
        if (mayManage) return;
        mayManage = true;
        document.documentElement.dataset.pbGate = 'open';
        message.textContent = '';
        listeners.splice(0).forEach(callback => callback());
      }, error => {
        if (auth.currentUser?.uid !== uid) return;
        trancar();
        message.textContent = error?.code === 'PERMISSION_DENIED'
          ? 'Esta conta não tem permissão de administrador.'
          : 'Não foi possível validar a permissão de administrador.';
      });
    }, () => {
      trancar();
      message.textContent = 'Não foi possível verificar a sessão. Recarregue a página.';
    });

    document.querySelectorAll('[data-pb-sign-out]').forEach(button => {
      button.addEventListener('click', async () => {
        button.disabled = true;
        try { await sair(); } catch (error) { button.disabled = false; }
      });
    });
  }

  window.PointBreakFirebase = Object.freeze({ database, enviarPedido, quandoAdmin });
  if (staff) document.addEventListener('DOMContentLoaded', prepararAcesso);
})();

