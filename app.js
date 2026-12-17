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
        let currentCustomProfile = { name: '', photo: '' };
        let unsubscribeMessages = null;
        let unsubscribeRooms = null;
        let unsubscribeUsers = null;
        let unsubscribeAllMessages = null;
        let currentRoomId = "lobby";
        let activeRooms = [
            { id: 'lobby', name: 'Lobby Utama', creatorUid: 'system', type: 'public', admins: ['system'] }
        ];
        let roomMembersMap = {};
        let allUsersMap = {};
        let roomUnreadMap = {};

        window.openRoomModal = function() {
            let modal = document.getElementById('roomModal');
            if (modal) modal.classList.remove('hidden');
        }

        window.closeRoomModal = function() {
            let modal = document.getElementById('roomModal');
            if (modal) modal.classList.add('hidden');
        }

        window.openProfileModal = function() {
            let modal = document.getElementById('profileModal');
            let nameInput = document.getElementById('editProfileName');
            let fileInput = document.getElementById('editProfilePhotoFile');
            if (nameInput && currentUser) nameInput.value = currentCustomProfile.name || currentUser.displayName || '';
            if (fileInput) fileInput.value = '';
            if (modal) modal.classList.remove('hidden');
        }

        window.closeProfileModal = function() {
            let modal = document.getElementById('profileModal');
            if (modal) modal.classList.add('hidden');
        }

        window.saveUserProfile = async function() {
            if (!currentUser) return;
            let nameInput = document.getElementById('editProfileName');
            let fileInput = document.getElementById('editProfilePhotoFile');
            let newName = nameInput ? nameInput.value.trim() : '';

            let isSuperAdmin = currentUser && currentUser.email === 'jr99id@gmail.com';
            if (!newName || (!isSuperAdmin && newName.length < 5)) {
                alert(isSuperAdmin ? "Nama tidak boleh kosong!" : "Nama minimal harus 5 karakter!");
                return;
            }

            let processSave = async (photoUrl) => {
                try {
                    let { doc, setDoc } = window.firebaseApp;
                    let userProfileData = {
                        uid: currentUser.uid,
                        name: newName,
                        photo: photoUrl,
                        email: currentUser.email || '',
                        updatedAt: Date.now()
                    };

                    await setDoc(doc(db, "users", currentUser.uid), userProfileData, { merge: true });
                    currentCustomProfile = { name: newName, photo: photoUrl };
                    
                    updateUserUI();
                    closeProfileModal();
                    alert("Profil berhasil diperbarui!");
                } catch(e) {
                    alert("Gagal menyimpan profil: " + e.message);
                }
            };

            if (fileInput && fileInput.files && fileInput.files[0]) {
                let file = fileInput.files[0];
                if (file.size > 1024 * 1024) {
                    alert("Ukuran foto terlalu besar! Maksimal 1MB.");
                    return;
                }
                let reader = new FileReader();
                reader.onload = function(uploadEvent) {
                    processSave(uploadEvent.target.result);
                };
                reader.readAsDataURL(file);
            } else {
                processSave(currentCustomProfile.photo || currentUser.photoURL || '');
            }
        };

        function updateUserUI() {
            let userSection = document.getElementById('userSection');
            if (!currentUser || !userSection) return;

            let displayName = currentCustomProfile.name || currentUser.displayName || 'Pengguna';
            let displayPhoto = currentCustomProfile.photo || currentUser.photoURL || 'https://via.placeholder.com/150';

            roomMembersMap[currentUser.uid] = displayName;

            userSection.innerHTML = `
                <div class="flex items-center space-x-2">
                    <img src="${displayPhoto}" class="w-8 h-8 rounded-full border border-slate-200 object-cover">
                    <span class="text-xs font-semibold text-slate-700 hidden sm:inline truncate max-w-[100px]">${displayName}</span>
                    <button onclick="openProfileModal()" class="text-[11px] bg-slate-100 hover:bg-slate-200 text-slate-700 px-2.5 py-1.5 rounded-lg font-medium transition flex items-center space-x-1" title="Setup Profil">
                        <span>⚙️</span>
                        <span class="hidden sm:inline">Setup</span>
                    </button>
                    <button onclick="logout()" class="text-xs bg-red-50 text-red-600 px-3 py-1.5 rounded-lg hover:bg-red-100 transition">Keluar</button>
                </div>
            `;
        }

        function loadAllUsers() {
            let { collection, onSnapshot } = window.firebaseApp;
            if (unsubscribeUsers) unsubscribeUsers();

            unsubscribeUsers = onSnapshot(collection(db, "users"), (snapshot) => {
                snapshot.forEach(docSnap => {
                    let data = docSnap.data();
                    if (data && data.uid) {
                        allUsersMap[data.uid] = data;
                        roomMembersMap[data.uid] = data.name;
                        if (currentUser && data.uid === currentUser.uid) {
                            currentCustomProfile = { name: data.name, photo: data.photo };
                            updateUserUI();
                        }
                    }
                });
                renderRoomList();
            }, (err) => {
                console.warn("Gagal memuat data pengguna:", err);
            });
        }

        window.createNewRoom = async function() {
            let input = document.getElementById('newRoomInput');
            if (!input || !currentUser) return;

            let myRoomsCount = activeRooms.filter(r => r.creatorUid === currentUser.uid).length;
            if (myRoomsCount >= 2) {
                alert("Maaf, kamu hanya bisa membuat maksimal 2 room!");
                return;
            }

            let roomName = input.value.trim();
            if (!roomName) return;
            let roomId = roomName.toLowerCase().replace(/[^a-z0-9]/g, '-') + '-' + Date.now().toString().slice(-4);
            
            let newRoomData = { 
                id: roomId, 
                name: roomName, 
                type: 'public', 
                creatorUid: currentUser.uid, 
                admins: [currentUser.uid],
                createdAt: Date.now()
            };

            try {
                let { doc, setDoc } = window.firebaseApp;
                await setDoc(doc(db, "rooms", roomId), newRoomData);
                input.value = '';
                closeRoomModal();
                switchRoom(roomId, roomName);
            } catch(e) {
                alert("Gagal membuat room: " + e.message);
            }
        };

        window.openRoomSettings = function() {
            let r = activeRooms.find(x => x.id === currentRoomId);
            if (!r) return;
            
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
                deleteContainer.style.display = r.id === 'lobby' ? 'none' : 'block';
            }

            renderAdminList(r);
            let modal = document.getElementById('roomSettingsModal');
            if (modal) modal.classList.remove('hidden');
        }

        window.closeRoomSettingsModal = function() {
            let modal = document.getElementById('roomSettingsModal');
            if (modal) modal.classList.add('hidden');
        }

        window.saveRoomSettings = async function() {
            let r = activeRooms.find(x => x.id === currentRoomId);
            let typeEl = document.getElementById('settingsRoomType');
            if (!r || r.id === 'lobby') return;
            r.type = typeEl ? typeEl.value : 'public';
            
            try {
                let { doc, updateDoc } = window.firebaseApp;
                await updateDoc(doc(db, "rooms", r.id), {
                    type: r.type,
                    admins: r.admins
                });
                closeRoomSettingsModal();
                renderRoomList();
                alert("Pengaturan room berhasil disimpan!");
            } catch(e) {
                alert("Gagal menyimpan pengaturan: " + e.message);
            }
        }

        window.addRoomAdmin = async function() {
            let r = activeRooms.find(x => x.id === currentRoomId);
            let uidSelect = document.getElementById('newAdminUid');
            if (!r || !uidSelect) return;
            let uid = uidSelect.value;
            if (!uid) return;
            if (!r.admins) r.admins = [r.creatorUid];
            if (!r.admins.includes(uid)) {
                r.admins.push(uid);
                try {
                    let { doc, updateDoc } = window.firebaseApp;
                    if (r.id !== 'lobby') {
                        await updateDoc(doc(db, "rooms", r.id), { admins: r.admins });
                    }
                    renderAdminList(r);
                    uidSelect.value = '';
                } catch(e) {
                    alert("Gagal menambah admin: " + e.message);
                }
            }
        }

        window.removeRoomAdmin = async function(uid) {
            let r = activeRooms.find(x => x.id === currentRoomId);
            if (!r || uid === r.creatorUid) return;
            r.admins = r.admins.filter(a => a !== uid);
            try {
                let { doc, updateDoc } = window.firebaseApp;
                if (r.id !== 'lobby') {
                    await updateDoc(doc(db, "rooms", r.id), { admins: r.admins });
                }
                renderAdminList(r);
            } catch(e) {
                alert("Gagal mencabut admin: " + e.message);
            }
        }

        function renderAdminList(r) {
            let container = document.getElementById('adminListDisplay');
            let selectEl = document.getElementById('newAdminUid');
            if (!container || !selectEl) return;
            
            let admins = r.admins || [r.creatorUid];
            let isUserAdminOrCreator = currentUser && (r.creatorUid === currentUser.uid || admins.includes(currentUser.uid) || r.id === 'lobby');

            let html = '<div class="font-semibold text-slate-700 mb-1">Daftar Admin & Member Room:</div>';
            
            html += '<div class="text-[10px] uppercase font-bold text-slate-400 mt-1">Admin:</div>';
            admins.forEach(adm => {
                let isCreator = adm === r.creatorUid || adm === 'system';
                let memberName = allUsersMap[adm]?.name || roomMembersMap[adm] || (adm === 'system' ? 'Sistem' : adm);
                html += `<div class="flex justify-between items-center bg-slate-50 px-2 py-1 rounded my-1"><span>${memberName} ${isCreator ? '(Pembuat)' : ''}</span>${(!isCreator && isUserAdminOrCreator) ? `<button onclick="removeRoomAdmin('${adm}')" class="text-red-500 font-bold hover:text-red-700 px-1" title="Cabut Admin">×</button>` : ''}</div>`;
            });

            container.innerHTML = html;

            let selectHtml = '<option value="">Pilih member...</option>';
            let combinedUsers = { ...roomMembersMap };
            Object.keys(allUsersMap).forEach(uid => {
                combinedUsers[uid] = allUsersMap[uid].name;
            });

            Object.keys(combinedUsers).forEach(uid => {
                if (!admins.includes(uid)) {
                    selectHtml += `<option value="${uid}">${combinedUsers[uid]}</option>`;
                }
            });
            selectEl.innerHTML = selectHtml;
        }

        window.clearCurrentRoomMessages = async function() {
            let r = activeRooms.find(x => x.id === currentRoomId);
            if (!r) return;
            let admins = r.admins || [r.creatorUid];
            let isCreatorOrAdmin = currentUser && (r.creatorUid === currentUser.uid || admins.includes(currentUser.uid) || r.id === 'lobby');
            if (!isCreatorOrAdmin) {
                alert("Hanya pembuat atau admin room yang dapat membersihkan chat room ini.");
                return;
            }
            if (!confirm("Yakin ingin menghapus seluruh pesan di room ini?")) return;

            try {
                let { collection, query, where, getDocs, doc, deleteDoc } = window.firebaseApp;
                let q = query(collection(db, "messages"), where("roomId", "==", currentRoomId));
                let snapshot = await getDocs(q);
                
                if (snapshot.empty) {
                    alert("Tidak ada pesan untuk dibersihkan di room ini.");
                    return;
                }

                let deletePromises = [];
                snapshot.forEach(documentSnapshot => {
                    deletePromises.push(deleteDoc(doc(db, "messages", documentSnapshot.id)));
                });

                await Promise.all(deletePromises);
                closeRoomSettingsModal();
                alert("Semua chat di room ini berhasil dibersihkan!");
            } catch(e) {
                alert("Gagal membersihkan chat: " + e.message);
            }
        };

        window.deleteCurrentActiveRoom = async function() {
            let r = activeRooms.find(x => x.id === currentRoomId);
            if (!r || r.id === 'lobby') return;
            if (!currentUser || r.creatorUid !== currentUser.uid) {
                alert("Hanya pembuat room yang dapat menghapus room ini.");
                return;
            }
            if (!confirm("Yakin ingin menghapus room ini?")) return;
            
            try {
                let { doc, deleteDoc } = window.firebaseApp;
                await deleteDoc(doc(db, "rooms", r.id));
                closeRoomSettingsModal();
                switchRoom('lobby', 'Lobby Utama');
            } catch(e) {
                alert("Gagal menghapus room: " + e.message);
            }
        }

        window.deleteRoom = async function(roomId) {
            let r = activeRooms.find(x => x.id === roomId);
            if (!r || roomId === 'lobby') return;
            if (!currentUser || r.creatorUid !== currentUser.uid) {
                alert("Hanya pembuat room yang dapat menghapus room ini.");
                return;
            }
            if (!confirm("Yakin ingin menghapus room ini?")) return;

            try {
                let { doc, deleteDoc } = window.firebaseApp;
                await deleteDoc(doc(db, "rooms", roomId));
                if (currentRoomId === roomId) {
                    switchRoom('lobby', 'Lobby Utama');
                }
            } catch(e) {
                alert("Gagal menghapus room: " + e.message);
            }
        };

        window.inviteToRoom = function() {
            let r = activeRooms.find(x => x.id === currentRoomId);
            let roomId = r ? r.id : 'lobby';
            let inviteText = window.location.href.split('?')[0] + `?room=${roomId}`;
            
            if (navigator.clipboard && navigator.clipboard.writeText) {
                navigator.clipboard.writeText(inviteText).then(() => {
                    alert("Berhasil menyalin link undangan:\n\n" + inviteText);
                }).catch(() => {
                    prompt("Salin link undangan ini:", inviteText);
                });
            } else {
                prompt("Salin link undangan ini:", inviteText);
            }
        };

        window.switchRoom = function(roomId, roomName) {
            currentRoomId = roomId;
            roomUnreadMap[roomId] = false; // Mematikan status unread saat room dibuka
            let nameEl = document.getElementById('currentRoomName');
            if (nameEl) nameEl.textContent = roomName;
            
            roomMembersMap = {};
            if (currentUser) {
                roomMembersMap[currentUser.uid] = currentCustomProfile.name || currentUser.displayName || 'Anda';
            }

            renderRoomList();
            loadMessages();
        };

        function loadRoomsFromFirebase() {
            let { collection, onSnapshot } = window.firebaseApp;
            if (unsubscribeRooms) unsubscribeRooms();

            unsubscribeRooms = onSnapshot(collection(db, "rooms"), (snapshot) => {
                let roomsMap = new Map();
                roomsMap.set('lobby', { id: 'lobby', name: 'Lobby Utama', creatorUid: 'system', type: 'public', admins: ['system'] });

                snapshot.forEach(docSnap => {
                    let data = docSnap.data();
                    if (data && data.id && data.name) {
                        roomsMap.set(data.id, data);
                    }
                });

                activeRooms = Array.from(roomsMap.values());
                renderRoomList();

                let urlParams = new URLSearchParams(window.location.search);
                let targetRoomId = urlParams.get('room');
                if (targetRoomId) {
                    let foundRoom = activeRooms.find(x => x.id === targetRoomId);
                    if (foundRoom) {
                        switchRoom(foundRoom.id, foundRoom.name);
                    }
                }
            }, (err) => {
                console.warn("Gagal memuat room dari Firebase:", err);
            });
        }

        window.openRoomSettingsFor = function(roomId) {
            let r = activeRooms.find(x => x.id === roomId);
            if (r) {
                switchRoom(roomId, r.name);
                openRoomSettings();
            }
        }

        window.filterRoomList = function() {
            renderRoomList();
        }

        function renderRoomList() {
            let container = document.getElementById('roomListContainer');
            let searchInput = document.getElementById('searchRoomInput');
            if (!container) return;

            let keyword = searchInput ? searchInput.value.toLowerCase().trim() : '';
            let html = '';

            activeRooms.forEach(r => {
                if (keyword && !r.name.toLowerCase().includes(keyword)) {
                    return;
                }

                let isActive = r.id === currentRoomId;
                let hasUnread = roomUnreadMap[r.id] && !isActive && r.id !== 'lobby';
                
                let btnClass = isActive 
                    ? 'room-btn px-3 py-1.5 rounded-lg bg-emerald-500 text-white font-medium shrink-0 transition text-xs shadow-sm flex items-center space-x-1.5' 
                    : 'room-btn px-3 py-1.5 rounded-lg bg-slate-100 text-slate-600 hover:bg-slate-200 font-medium shrink-0 transition text-xs shadow-sm flex items-center space-x-1.5';
                
                let unreadBadge = hasUnread ? `<span class="w-2.5 h-2.5 rounded-full bg-red-500 animate-ping ml-1 shrink-0"></span>` : '';
                let isCreator = currentUser && r.creatorUid === currentUser.uid;
                let isLobbyAdmin = currentUser && currentUser.email === 'jr99id@gmail.com';
                let showSettings = isCreator || (r.id === 'lobby' && isLobbyAdmin);
                
                let settingsBtn = showSettings ? `<button onclick="event.stopPropagation(); openRoomSettingsFor('${r.id}')" class="ml-1 text-[10px] bg-black/10 hover:bg-black/20 px-1.5 py-0.5 rounded" title="Pengaturan Room">⚙️</button>` : '';
                let deleteBtn = (isCreator && r.id !== 'lobby') ? `<span onclick="event.stopPropagation(); deleteRoom('${r.id}')" class="ml-1 text-xs opacity-75 hover:opacity-100 font-bold" title="Hapus Room">×</span>` : '';
                
                html += `<button onclick="switchRoom('${r.id}', '${r.name}')" data-room="${r.id}" class="${btnClass}"><span>${r.name}</span>${unreadBadge}${settingsBtn}${deleteBtn}</button>`;
            });

            if (!html) {
                html = `<div class="text-[11px] text-slate-400 py-1">Room tidak ditemukan.</div>`;
            }

            container.innerHTML = html;
        }

        function updateConnectionStatus(isOnline) {
            let badge = document.getElementById('connectionStatus');
            if (!badge) return;
            if (isOnline) {
                badge.textContent = 'Online';
                badge.className = 'text-[11px] font-medium px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200';
            } else {
                badge.textContent = 'Lokal (HP ini)';
                badge.className = 'text-[11px] font-medium px-2.5 py-1 rounded-full bg-slate-100 text-slate-600';
            }
        }

        async function initApp() {
            if (!window.firebaseApp) {
                setTimeout(initApp, 500);
                return;
            }

            try {
                let { initializeApp, getFirestore, getAuth, GoogleAuthProvider, signInWithPopup, signInWithRedirect, getRedirectResult, signOut, onAuthStateChanged, doc, getDoc, setDoc } = window.firebaseApp;
                
                app = initializeApp(defaultConfig);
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
                        try {
                            await signInWithRedirect(auth, provider);
                        } catch(err) {
                            alert("Gagal Login Google (" + err.code + "): " + err.message);
                        }
                    }
                };

                window.logout = async function() {
                    try {
                        await signOut(auth);
                    } catch(e) {}
                };

                onAuthStateChanged(auth, async (user) => {
                    currentUser = user;
                    let loginView = document.getElementById('loginView');
                    let chatView = document.getElementById('chatView');

                    if (user) {
                        try {
                            let userDocRef = doc(db, "users", user.uid);
                            let userSnap = await getDoc(userDocRef);
                            if (userSnap.exists()) {
                                let data = userSnap.data();
                                currentCustomProfile = { name: data.name || user.displayName, photo: data.photo || user.photoURL };
                            } else {
                                currentCustomProfile = { name: user.displayName || 'Pengguna', photo: user.photoURL || '' };
                                await setDoc(userDocRef, {
                                    uid: user.uid,
                                    name: currentCustomProfile.name,
                                    photo: currentCustomProfile.photo,
                                    email: user.email || '',
                                    createdAt: Date.now()
                                });
                            }
                        } catch(e) {
                            currentCustomProfile = { name: user.displayName || 'Pengguna', photo: user.photoURL || '' };
                        }

                        updateUserUI();
                        loginView.classList.add('hidden');
                        chatView.classList.remove('hidden');
                        loadRoomsFromFirebase();
                        loadAllUsers();
                        loadMessages();
                        monitorAllRoomsForNotifications();
                    } else {
                        let userSection = document.getElementById('userSection');
                        if (userSection) userSection.innerHTML = '';
                        loginView.classList.remove('hidden');
                        chatView.classList.add('hidden');
                        if (unsubscribeMessages) unsubscribeMessages();
                        if (unsubscribeRooms) unsubscribeRooms();
                        if (unsubscribeUsers) unsubscribeUsers();
                        if (unsubscribeAllMessages) unsubscribeAllMessages();
                    }
                });

            } catch(e) {
                updateConnectionStatus(false);
            }
        }

        window.sendImage = function(event) {
            if (!currentUser) return;
            let file = event.target.files[0];
            if (!file) return;

            if (file.size > 1024 * 1024) {
                alert("Ukuran gambar terlalu besar! Maksimal 1MB.");
                event.target.value = '';
                return;
            }

            let reader = new FileReader();
            reader.onload = async function(e) {
                let imageUrl = e.target.result;
                let finalName = currentCustomProfile.name || currentUser.displayName || 'Pengguna';
                let finalPhoto = currentCustomProfile.photo || currentUser.photoURL || '';

                try {
                    let { collection, addDoc } = window.firebaseApp;
                    await addDoc(collection(db, "messages"), {
                        type: 'image',
                        imageUrl: imageUrl,
                        text: '[Gambar]',
                        uid: currentUser.uid,
                        name: finalName,
                        photo: finalPhoto,
                        roomId: currentRoomId,
                        createdAt: Date.now()
                    });
                } catch(err) {
                    alert("Gagal kirim gambar: " + err.message);
                } finally {
                    event.target.value = '';
                }
            };
            reader.readAsDataURL(file);
        };

        window.sendMessage = async function(e) {
            e.preventDefault();
            if (!currentUser) return;
            let input = document.getElementById('messageInput');
            let text = input.value.trim();
            if (!text) return;

            let finalName = currentCustomProfile.name || currentUser.displayName || 'Pengguna';
            let finalPhoto = currentCustomProfile.photo || currentUser.photoURL || '';

            try {
                let { collection, addDoc } = window.firebaseApp;
                await addDoc(collection(db, "messages"), {
                    type: 'text',
                    text: text,
                    uid: currentUser.uid,
                    name: finalName,
                    photo: finalPhoto,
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
                let senderName = m.name;
                let senderPhoto = m.photo;

                if (allUsersMap[m.uid]) {
                    senderName = allUsersMap[m.uid].name || senderName;
                    senderPhoto = allUsersMap[m.uid].photo || senderPhoto;
                }

                if (m.uid && senderName) {
                    roomMembersMap[m.uid] = senderName;
                }

                let isMe = currentUser && m.uid === currentUser.uid;
                if (m.type === 'image' && m.imageUrl) {
                    html += `
                        <div class="flex items-start space-x-3 ${isMe ? 'flex-row-reverse space-x-reverse' : ''}">
                            <img src="${senderPhoto || 'https://via.placeholder.com/150'}" class="w-8 h-8 rounded-full border border-slate-200 mt-1 shrink-0 object-cover">
                            <div class="flex flex-col ${isMe ? 'items-end' : 'items-start'} max-w-[75%] sm:max-w-[70%]">
                                <div class="text-[10px] text-slate-500 mb-1 font-medium px-1">${senderName || 'Anonim'}</div>
                                <img src="${m.imageUrl}" alt="Gambar" class="max-w-[200px] sm:max-w-[260px] rounded-xl shadow-sm border border-slate-200 object-cover bg-white">
                            </div>
                        </div>
                    `;
                } else {
                    html += `
                        <div class="flex items-start space-x-3 ${isMe ? 'flex-row-reverse space-x-reverse' : ''}">
                            <img src="${senderPhoto || 'https://via.placeholder.com/150'}" class="w-8 h-8 rounded-full border border-slate-200 mt-1 shrink-0 object-cover">
                            <div class="max-w-[75%] sm:max-w-[70%] ${isMe ? 'bg-emerald-500 text-white rounded-2xl rounded-tr-none' : 'bg-slate-100 text-slate-800 rounded-2xl rounded-tl-none'} px-3.5 py-2 shadow-sm">
                                <div class="text-[10px] opacity-75 mb-0.5 font-medium">${senderName || 'Anonim'}</div>
                                <div class="text-xs break-words">${escapeHtml(m.text)}</div>
                            </div>
                        </div>
                    `;
                }
            });
            msgContainer.innerHTML = html;
            msgContainer.scrollTop = msgContainer.scrollHeight;
        }

        function monitorAllRoomsForNotifications() {
            let { collection, onSnapshot } = window.firebaseApp;
            if (unsubscribeAllMessages) unsubscribeAllMessages();

            window.globalLoadTime = window.globalLoadTime || Date.now();
            unsubscribeAllMessages = onSnapshot(collection(db, "messages"), (snapshot) => {
                let changes = snapshot.docChanges();
                if ("Notification" in window && Notification.permission !== "granted" && Notification.permission !== "denied") {
                    Notification.requestPermission();
                }

                changes.forEach(change => {
                    if (change.type === 'added') {
                        let data = change.doc.data();
                        if (currentUser && data.uid !== currentUser.uid) {
                            let msgRoomId = data.roomId || 'lobby';
                            if (msgRoomId !== 'lobby' && msgRoomId !== currentRoomId) {
                                roomUnreadMap[msgRoomId] = true;
                                renderRoomList();

                                let targetRoom = activeRooms.find(x => x.id === msgRoomId);
                                let roomName = targetRoom ? targetRoom.name : 'Room';
                                let senderName = allUsersMap[data.uid]?.name || data.name || 'Seseorang';

                                if (Notification.permission === 'granted') {
                                    new Notification(`${senderName} mengirim pesan di room ${roomName}`, {
                                        body: data.text,
                                        icon: data.photo || 'https://via.placeholder.com/150'
                                    });
                                }
                            }
                        }
                    }
                });
            }, (err) => {
                console.warn("Error monitoring messages:", err);
            });
        }

        function loadMessages() {
            let { collection, onSnapshot, query, where } = window.firebaseApp;
            if (unsubscribeMessages) unsubscribeMessages();

            let q = query(collection(db, "messages"), where("roomId", "==", currentRoomId));
            
            unsubscribeMessages = onSnapshot(q, (snapshot) => {
                let docs = [];
                snapshot.forEach(docSnap => {
                    docs.push({ id: docSnap.id, ...docSnap.data() });
                });
                docs.sort((a, b) => a.createdAt - b.createdAt);
                updateConnectionStatus(true);
                renderMessagesList(docs);
            }, (err) => {
                updateConnectionStatus(false);
            });
        }

        function escapeHtml(text) {
            let map = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' };
            return text.replace(/[&<>"']/g, function(m) { return map[m]; });
        }

        window.onload = initApp;