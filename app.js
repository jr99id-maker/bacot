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
        let currentRoomId = "lobby";
        let memoryStorage = {};
        let activeRooms = [
            { id: 'lobby', name: 'Lobby Utama', creatorUid: 'system', type: 'public', admins: ['system'] }
        ];
        let roomMembersMap = {}; // Menyimpan data user (uid -> name) yang aktif di room

        window.openRoomModal = function() {
            let modal = document.getElementById('roomModal');
            if (modal) modal.classList.remove('hidden');
        }

        window.closeRoomModal = function() {
            let modal = document.getElementById('roomModal');
            if (modal) modal.classList.add('hidden');
        }

        window.createNewRoom = function() {
            let input = document.getElementById('newRoomInput');
            if (!input || !currentUser) return;
            let roomName = input.value.trim();
            if (!roomName) return;
            let roomId = roomName.toLowerCase().replace(/[^a-z0-9]/g, '-') + '-' + Date.now().toString().slice(-4);
            
            let newRoomData = { 
                id: roomId, 
                name: roomName, 
                type: 'public', 
                creatorUid: currentUser.uid, 
                admins: [currentUser.uid] 
            };

            if (!activeRooms.some(r => r.id === roomId)) {
                activeRooms.push(newRoomData);
                saveRoomList();
            }

            input.value = '';
            closeRoomModal();
            switchRoom(roomId, roomName);
            renderRoomList();
        };

        window.openRoomSettings = function() {
            let r = activeRooms.find(x => x.id === currentRoomId);
            if (!r) return;
            
            // Cek hak akses: hanya pembuat atau admin (atau siapa saja jika lobby untuk demo)
            let isCreatorOrAdmin = currentUser && (r.creatorUid === currentUser.uid || (r.admins && r.admins.includes(currentUser.uid)) || r.id === 'lobby');
            if (!isCreatorOrAdmin && r.creatorUid !== 'system') {
                alert("Hanya pembuat atau admin room yang dapat mengatur room ini.");
                return;
            }

            let nameEl = document.getElementById('settingsRoomName');
            let typeEl = document.getElementById('settingsRoomType');
            let deleteContainer = document.getElementById('deleteRoomContainer');

            if (nameEl) nameEl.textContent = "Room: " + r.name;
            if (typeEl) typeEl.value = r.type || 'public';
            if (deleteContainer) {
                if (r.id === 'lobby') {
                    deleteContainer.style.display = 'none';
                } else {
                    deleteContainer.style.display = 'block';
                }
            }

            renderAdminList(r);
            let modal = document.getElementById('roomSettingsModal');
            if (modal) modal.classList.remove('hidden');
        }

        window.closeRoomSettingsModal = function() {
            let modal = document.getElementById('roomSettingsModal');
            if (modal) modal.classList.add('hidden');
        }

        window.saveRoomSettings = function() {
            let r = activeRooms.find(x => x.id === currentRoomId);
            let typeEl = document.getElementById('settingsRoomType');
            if (!r) return;
            r.type = typeEl ? typeEl.value : 'public';
            saveRoomList();
            closeRoomSettingsModal();
            renderRoomList();
            alert("Pengaturan room berhasil disimpan!");
        }

        window.addRoomAdmin = function() {
            let r = activeRooms.find(x => x.id === currentRoomId);
            let uidSelect = document.getElementById('newAdminUid');
            if (!r || !uidSelect) return;
            let uid = uidSelect.value;
            if (!uid) return;
            if (!r.admins) r.admins = [r.creatorUid];
            if (!r.admins.includes(uid)) {
                r.admins.push(uid);
                saveRoomList();
                renderAdminList(r);
                uidSelect.value = '';
            }
        }

        window.removeRoomAdmin = function(uid) {
            let r = activeRooms.find(x => x.id === currentRoomId);
            if (!r || uid === r.creatorUid) return;
            r.admins = r.admins.filter(a => a !== uid);
            saveRoomList();
            renderAdminList(r);
        }

        function renderAdminList(r) {
            let container = document.getElementById('adminListDisplay');
            let selectEl = document.getElementById('newAdminUid');
            if (!container || !selectEl) return;
            
            let admins = r.admins || [r.creatorUid];
            let isUserAdminOrCreator = currentUser && (r.creatorUid === currentUser.uid || admins.includes(currentUser.uid) || r.id === 'lobby');

            let html = '<div class="font-semibold text-slate-700 mb-1">Daftar Admin & Member Room:</div>';
            
            // Render Admin
            html += '<div class="text-[10px] uppercase font-bold text-slate-400 mt-1">Admin:</div>';
            admins.forEach(adm => {
                let isCreator = adm === r.creatorUid || adm === 'system';
                let memberName = roomMembersMap[adm] || (adm === 'system' ? 'Sistem' : adm);
                html += `<div class="flex justify-between items-center bg-slate-50 px-2 py-1 rounded my-1"><span>${memberName} ${isCreator ? '(Pembuat)' : ''}</span>${(!isCreator && isUserAdminOrCreator) ? `<button onclick="removeRoomAdmin('${adm}')" class="text-red-500 font-bold hover:text-red-700 px-1" title="Cabut Admin">×</button>` : ''}</div>`;
            });

            // Render Member Lainnya
            html += '<div class="text-[10px] uppercase font-bold text-slate-400 mt-2">Member Lainnya:</div>';
            let memberCount = 0;
            Object.keys(roomMembersMap).forEach(uid => {
                if (!admins.includes(uid)) {
                    memberCount++;
                    let memberName = roomMembersMap[uid];
                    let canKick = isUserAdminOrCreator;
                    html += `<div class="flex justify-between items-center bg-slate-50 px-2 py-1 rounded my-1"><span>${memberName}</span>${canKick ? `<button onclick="kickRoomMember('${uid}')" class="text-xs bg-red-50 text-red-600 hover:bg-red-100 px-2 py-0.5 rounded font-medium">Kick</button>` : ''}</div>`;
                }
            });
            if (memberCount === 0) {
                html += '<div class="text-slate-400 text-[10px] italic">Belum ada member lain di room ini.</div>';
            }

            container.innerHTML = html;

            // Render opsi dropdown member yang belum jadi admin
            let selectHtml = '<option value="">Pilih member...</option>';
            Object.keys(roomMembersMap).forEach(uid => {
                if (!admins.includes(uid)) {
                    selectHtml += `<option value="${uid}">${roomMembersMap[uid]}</option>`;
                }
            });
            selectEl.innerHTML = selectHtml;
        }

        window.kickRoomMember = function(uid) {
            let r = activeRooms.find(x => x.id === currentRoomId);
            if (!r) return;
            let isUserAdminOrCreator = currentUser && (r.creatorUid === currentUser.uid || (r.admins && r.admins.includes(currentUser.uid)) || r.id === 'lobby');
            if (!isUserAdminOrCreator) {
                alert("Hanya pembuat atau admin room yang dapat mengeluarkan member.");
                return;
            }
            if (uid === r.creatorUid || (r.admins && r.admins.includes(uid))) {
                alert("Tidak dapat mengeluarkan sesama admin atau pembuat room!");
                return;
            }
            if (!confirm("Yakin ingin mengeluarkan member ini dari room?")) return;

            // Hapus dari map member lokal
            delete roomMembersMap[uid];
            renderAdminList(r);
            alert("Member berhasil dikeluarkan dari room.");
        }

        window.deleteCurrentActiveRoom = function() {
            let r = activeRooms.find(x => x.id === currentRoomId);
            if (!r || r.id === 'lobby') return;
            if (!currentUser || r.creatorUid !== currentUser.uid) {
                alert("Hanya pembuat room yang dapat menghapus room ini.");
                return;
            }
            if (!confirm("Yakin ingin menghapus room ini?")) return;
            activeRooms = activeRooms.filter(x => x.id !== currentRoomId);
            saveRoomList();
            closeRoomSettingsModal();
            switchRoom('lobby', 'Lobby Utama');
        }

        window.deleteRoom = function(roomId) {
            let r = activeRooms.find(x => x.id === roomId);
            if (!r || roomId === 'lobby') return;
            if (!currentUser || r.creatorUid !== currentUser.uid) {
                alert("Hanya pembuat room yang dapat menghapus room ini.");
                return;
            }
            if (!confirm("Yakin ingin menghapus room ini?")) return;
            activeRooms = activeRooms.filter(x => x.id !== roomId);
            saveRoomList();
            if (currentRoomId === roomId) {
                switchRoom('lobby', 'Lobby Utama');
            } else {
                renderRoomList();
            }
        };

        window.switchRoom = function(roomId, roomName) {
            currentRoomId = roomId;
            let nameEl = document.getElementById('currentRoomName');
            if (nameEl) nameEl.textContent = roomName;
            
            roomMembersMap = {};
            if (currentUser) {
                roomMembersMap[currentUser.uid] = currentUser.displayName || 'Anda';
            }

            renderRoomList();
            loadMessages();
        };

        function saveRoomList() {
            safeSetItem('ngebacot_rooms_list', JSON.stringify(activeRooms));
        }

        function loadRoomList() {
            let saved = safeGetItem('ngebacot_rooms_list');
            if (saved) {
                try {
                    let parsed = JSON.parse(saved);
                    if (Array.isArray(parsed) && parsed.length > 0) {
                        let roomMap = new Map();
                        activeRooms.forEach(r => roomMap.set(r.id, r));
                        parsed.forEach(r => {
                            if (r.name.toLowerCase() !== 'tes' && r.name.toLowerCase() !== 'halo') {
                                roomMap.set(r.id, r);
                            }
                        });
                        activeRooms = Array.from(roomMap.values());
                    }
                } catch(e) {}
            }
            if (!activeRooms.some(r => r.id === 'lobby')) {
                activeRooms.unshift({ id: 'lobby', name: 'Lobby Utama', creatorUid: 'system', type: 'public', admins: ['system'] });
            }
            renderRoomList();
        }

        window.addEventListener('storage', (e) => {
            if (e.key === 'ngebacot_rooms_list') {
                loadRoomList();
            }
        });

        // Sinkronisasi otomatis daftar room setiap 3 detik
        setInterval(() => {
            let saved = safeGetItem('ngebacot_rooms_list');
            if (saved) {
                try {
                    let parsed = JSON.parse(saved);
                    if (Array.isArray(parsed) && parsed.length !== activeRooms.length) {
                        loadRoomList();
                    }
                } catch(e) {}
            }
        }, 3000);

        window.openRoomSettingsFor = function(roomId) {
            switchRoom(roomId, activeRooms.find(r => r.id === roomId)?.name || roomId);
            openRoomSettings();
        }

        function renderRoomList() {
            let container = document.getElementById('roomListContainer');
            if (!container) return;
            let html = '';
            activeRooms.forEach(r => {
                let isActive = r.id === currentRoomId;
                let btnClass = isActive 
                    ? 'room-btn px-3 py-1.5 rounded-lg bg-orange-500 text-white font-medium shrink-0 transition text-xs shadow-sm flex items-center space-x-1' 
                    : 'room-btn px-3 py-1.5 rounded-lg bg-slate-100 text-slate-600 hover:bg-slate-200 font-medium shrink-0 transition text-xs shadow-sm flex items-center space-x-1';
                
                let isCreator = currentUser && r.creatorUid === currentUser.uid;
                let showSettings = isCreator || r.id === 'lobby';
                
                let settingsBtn = showSettings ? `<button onclick="event.stopPropagation(); openRoomSettingsFor('${r.id}')" class="ml-1 text-[10px] bg-black/10 hover:bg-black/20 px-1.5 py-0.5 rounded" title="Pengaturan Room">⚙️</button>` : '';
                let deleteBtn = (isCreator && r.id !== 'lobby') ? `<span onclick="event.stopPropagation(); deleteRoom('${r.id}')" class="ml-1 text-xs opacity-75 hover:opacity-100 font-bold" title="Hapus Room">×</span>` : '';
                
                html += `<button onclick="switchRoom('${r.id}', '${r.name}')" data-room="${r.id}" class="${btnClass}"><span>${r.name}</span>${settingsBtn}${deleteBtn}</button>`;
            });
            container.innerHTML = html;
        }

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

                getRedirectResult(auth).catch((e) => {
                    console.error("Redirect Error:", e);
                });

                window.loginWithGoogle = async function() {
                    let provider = new GoogleAuthProvider();
                    try {
                        await signInWithPopup(auth, provider);
                    } catch(e) {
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
                        if (currentUser) {
                            roomMembersMap[currentUser.uid] = currentUser.displayName || 'Anda';
                        }
                        userSection.innerHTML = `
                            <div class="flex items-center space-x-2">
                                <img src="${user.photoURL || 'https://via.placeholder.com/150'}" class="w-8 h-8 rounded-full border border-slate-200">
                                <span class="text-xs font-semibold text-slate-700 hidden sm:inline">${user.displayName}</span>
                                <button onclick="logout()" class="text-xs bg-red-50 text-red-600 px-3 py-1.5 rounded-lg hover:bg-red-100 transition">Keluar</button>
                            </div>
                        `;
                        loginView.classList.add('hidden');
                        chatView.classList.remove('hidden');
                        loadRoomList();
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
                    roomId: currentRoomId,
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
                msgContainer.innerHTML = `<div class="text-center text-slate-400 text-sm py-10">Belum ada bacotan nih di room ini. Mulai ngobrol yuk!</div>`;
                return;
            }

            docs.forEach(m => {
                if (m.uid && m.name) {
                    roomMembersMap[m.uid] = m.name;
                }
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
            let { collection, onSnapshot, query, where } = window.firebaseApp;
            let cached = safeGetItem('ngebacot_messages_backup_' + currentRoomId);
            if (cached) {
                try {
                    renderMessagesList(JSON.parse(cached));
                } catch (e) {}
            } else {
                renderMessagesList([]);
            }

            if (unsubscribeMessages) unsubscribeMessages();
            
            let q = query(collection(db, "messages"), where("roomId", "==", currentRoomId));
            
            unsubscribeMessages = onSnapshot(q, (snapshot) => {
                let docs = [];
                snapshot.forEach(docSnap => {
                    docs.push({ id: docSnap.id, ...docSnap.data() });
                });
                docs.sort((a, b) => a.createdAt - b.createdAt);
                safeSetItem('ngebacot_messages_backup_' + currentRoomId, JSON.stringify(docs));
                updateConnectionStatus(true);
                renderMessagesList(docs);
            }, (err) => {
                console.warn("Query with where failed, fallback to all messages:", err);
                unsubscribeMessages = onSnapshot(collection(db, "messages"), (snapshot) => {
                    let docs = [];
                    snapshot.forEach(docSnap => {
                        let data = docSnap.data();
                        if (!data.roomId || data.roomId === currentRoomId) {
                            docs.push({ id: docSnap.id, ...data });
                        }
                    });
                    docs.sort((a, b) => a.createdAt - b.createdAt);
                    updateConnectionStatus(true);
                    renderMessagesList(docs);
                }, () => {
                    updateConnectionStatus(false);
                });
            });
        }

        function escapeHtml(text) {
            let map = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' };
            return text.replace(/[&<>"']/g, function(m) { return map[m]; });
        }

        window.onload = initApp;