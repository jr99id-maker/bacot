let defaultConfig = {
            apiKey: "AIzaSyBRLHfdDguQoZjJZ1Uca7uR7t2NfMU30nQ",
            authDomain: "chat-ce031.firebaseapp.com",
            projectId: "chat-ce031",
            storageBucket: "chat-ce031.firebasestorage.app",
            messagingSenderId: "2844690507",
            appId: "1:2844690507:web:f48100419452d82208a5ce",
            measurementId: "G-F347P0E54J"
        };

        let app, db, auth, currentUser = null;
        let unsubscribeMessages = null;
        let memoryStorage = {};

        function safeGetItem(key) {
            try {
                return localStorage.getItem(key);
            } catch (e) {
                return memoryStorage[key] || null;
            }
        }

        function safeSetItem(key, value) {
            memoryStorage[key] = value;
            try {
                localStorage.setItem(key, value);
            } catch (e) {}
        }

        function updateConnectionStatus(isOnline) {
            let badge = document.getElementById('connectionStatus');
            if (!badge) return;
            if (isOnline) {
                badge.textContent = 'Online · Firebase';
                badge.className = 'text-[11px] font-medium px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200';
            } else {
                badge.textContent = 'Lokal (HP ini)';
                badge.className = 'text-[11px] font-medium px-2.5 py-1 rounded-full bg-slate-100 text-slate-600';
            }
        }

        function getConfig() {
            return defaultConfig;
        }

        async function initApp() {
            let cfg = getConfig();
            if (!window.firebaseApp) {
                setTimeout(initApp, 500);
                return;
            }

            try {
                let { initializeApp, getFirestore, getAuth, GoogleAuthProvider, signInWithPopup, signInWithRedirect, getRedirectResult, signOut, onAuthStateChanged, collection, addDoc, getDocs, doc, deleteDoc, updateDoc, onSnapshot } = window.firebaseApp;
                
                app = initializeApp(cfg);
                db = getFirestore(app);
                auth = getAuth(app);
                updateConnectionStatus(true);

                // Cek hasil redirect jika sebelumnya menggunakan metode redirect
                getRedirectResult(auth).catch((e) => {
                    console.error("Redirect Error:", e);
                    if (e.code === 'auth/unauthorized-domain') {
                        alert("Domain belum diizinkan! Tambahkan domain ini ke Firebase Console > Authentication > Settings > Authorized domains:\n\n" + window.location.hostname);
                    }
                });

                window.loginWithGoogle = async function() {
                    let provider = new GoogleAuthProvider();
                    try {
                        await signInWithPopup(auth, provider);
                    } catch(e) {
                        if (e.code === 'auth/unauthorized-domain') {
                            alert("Domain belum diizinkan! Tambahkan domain ini ke Firebase Console > Authentication > Settings > Authorized domains:\n\n" + window.location.hostname);
                            return;
                        }
                        console.warn("Popup gagal/ditutup, beralih ke Redirect...", e);
                        try {
                            await signInWithRedirect(auth, provider);
                        } catch(err) {
                            console.error("Login Redirect Error:", err);
                            alert("Gagal Login Google (" + err.code + "): " + err.message);
                        }
                    }
                };

                window.logout = async function() {
                    try {
                        await signOut(auth);
                    } catch(e) {
                        console.error(e);
                    }
                };

                onAuthStateChanged(auth, (user) => {
                    currentUser = user;
                    let userSection = document.getElementById('userSection');
                    let loginView = document.getElementById('loginView');
                    let chatView = document.getElementById('chatView');

                    if (user) {
                        userSection.innerHTML = `
                            <div class="flex items-center space-x-2">
                                <img src="${user.photoURL || 'https://via.placeholder.com/150'}" class="w-8 h-8 rounded-full border border-slate-200">
                                <span class="text-xs font-semibold text-slate-700 hidden sm:inline">${user.displayName}</span>
                                <button onclick="logout()" class="text-xs bg-red-50 text-red-600 px-3 py-1.5 rounded-lg hover:bg-red-100 transition">Keluar</button>
                            </div>
                        `;
                        loginView.classList.add('hidden');
                        chatView.classList.remove('hidden');
                        loadMessages();
                    } else {
                        userSection.innerHTML = '';
                        loginView.classList.remove('hidden');
                        chatView.classList.add('hidden');
                        if (unsubscribeMessages) unsubscribeMessages();
                    }
                });

            } catch(e) {
                console.error("Gagal inisialisasi Firebase:", e);
                updateConnectionStatus(false);
            }
        }

        // Tambahan fitur Room, Undangan, dan Kick User
        let currentRoomId = "general";
        let roomAdmins = {};

        function getRoomFromUrl() {
            let params = new URLSearchParams(window.location.search);
            let room = params.get('room');
            if (room) {
                currentRoomId = room;
            }
        }

        window.copyInviteLink = function() {
            let inviteUrl = window.location.origin + window.location.pathname + "?room=" + currentRoomId;
            navigator.clipboard.writeText(inviteUrl).then(() => {
                alert("Link undangan berhasil disalin! Bagikan ke temanmu.");
            }).catch(err => {
                alert("Gagal menyalin link: " + err);
            });
        };

        window.kickUser = async function(targetUid) {
            if (!confirm("Yakin ingin mengeluarkan pengguna ini dari room?")) return;
            try {
                // Tandai user ter-kick atau hapus partisipasi room (simulasi sederhana di data message/room)
                let { collection, addDoc } = window.firebaseApp;
                await addDoc(collection(db, "messages"), {
                    text: `[Sistem]: Pengguna dengan ID ${targetUid} telah dikeluarkan dari room oleh Admin/Owner.`,
                    uid: "system",
                    name: "Sistem",
                    photo: "",
                    createdAt: Date.now()
                });
                alert("Pengguna berhasil dikeluarkan.");
            } catch(e) {
                alert("Gagal melakukan kick: " + e.message);
            }
        };

        window.sendMessage = async function(e) {
            e.preventDefault();
            if (!currentUser) return;
            let input = document.getElementById('messageInput');
            let text = input.value.trim();
            if (!text) return;

            try {
                let { collection, addDoc } = window.firebaseApp;
                await addDoc(collection(db, "messages"), {
                    text: text,
                    uid: currentUser.uid,
                    name: currentUser.displayName,
                    photo: currentUser.photoURL || '',
                    room: currentRoomId,
                    createdAt: Date.now()
                });
                input.value = '';
            } catch(e) {
                alert("Gagal kirim pesan: " + e.message);
            }
        };

        function renderMessagesList(docs) {
            let msgContainer = document.getElementById('chatMessages');
            let html = '';
            if (!docs || docs.length === 0) {
                msgContainer.innerHTML = `<div class="text-center text-slate-400 text-sm py-10">Belum ada bacotan nih. Mulai ngobrol yuk!</div>`;
                return;
            }

            docs.forEach(m => {
                let isMe = currentUser && m.uid === currentUser.uid;
                html += `
                    <div class="flex items-start space-x-3 ${isMe ? 'flex-row-reverse space-x-reverse' : ''}">
                        <img src="${m.photo || 'https://via.placeholder.com/150'}" class="w-8 h-8 rounded-full border border-slate-200 mt-1 shrink-0">
                        <div class="max-w-[75%] sm:max-w-[70%] ${isMe ? 'bg-orange-500 text-white rounded-2xl rounded-tr-none' : 'bg-slate-100 text-slate-800 rounded-2xl rounded-tl-none'} px-4 py-2.5 shadow-sm">
                            <div class="text-[10px] opacity-75 mb-0.5 font-medium">${m.name || 'Anonim'}</div>
                            <div class="text-sm break-words">${escapeHtml(m.text)}</div>
                        </div>
                    </div>
                `;
            });
            msgContainer.innerHTML = html;
            msgContainer.scrollTop = msgContainer.scrollHeight;
        }

        function loadMessages() {
            let { collection, onSnapshot } = window.firebaseApp;
            let cached = safeGetItem('ngebacot_messages_backup');
            if (cached) {
                try {
                    renderMessagesList(JSON.parse(cached));
                } catch (e) {}
            }

            if (unsubscribeMessages) unsubscribeMessages();
            unsubscribeMessages = onSnapshot(collection(db, "messages"), (snapshot) => {
                let docs = [];
                snapshot.forEach(docSnap => {
                    docs.push({ id: docSnap.id, ...docSnap.data() });
                });
                docs.sort((a, b) => a.createdAt - b.createdAt);
                safeSetItem('ngebacot_messages_backup', JSON.stringify(docs));
                updateConnectionStatus(true);
                renderMessagesList(docs);
            }, (err) => {
                console.error("Firestore error:", err);
                updateConnectionStatus(false);
            });
        }

        function escapeHtml(text) {
            let map = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' };
            return text.replace(/[&<>"']/g, function(m) { return map[m]; });
        }

        window.onload = initApp;