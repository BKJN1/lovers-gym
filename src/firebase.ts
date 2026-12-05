import { initializeApp } from 'firebase/app'
import { browserLocalPersistence, indexedDBLocalPersistence, initializeAuth } from 'firebase/auth'
import { getFirestore } from 'firebase/firestore'

/*
 * Проект Firebase «lovers-gym». Этот конфиг не секрет — он всегда попадает в код веб-приложения.
 * Данные защищают правила Firestore: каждый пользователь видит только users/{свой uid}.
 */
const firebaseConfig = {
  apiKey: 'AIzaSyDhwGgJASMDZ9MGqsFEU2xi5SHZJzEt_Y0',
  authDomain: 'lovers-gym.firebaseapp.com',
  projectId: 'lovers-gym',
  storageBucket: 'lovers-gym.firebasestorage.app',
  messagingSenderId: '76529194707',
  appId: '1:76529194707:web:ac7ca2865b290696fba626',
}

export const app = initializeApp(firebaseConfig)

/** Вход запоминается на устройстве (IndexedDB) — при открытии приложения логин не спрашивается */
export const auth = initializeAuth(app, { persistence: [indexedDBLocalPersistence, browserLocalPersistence] })
auth.languageCode = 'ru'

export const fs = getFirestore(app)
