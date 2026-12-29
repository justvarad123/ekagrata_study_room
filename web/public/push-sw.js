/* Shows return-time reminders when the site is not open. */
importScripts('https://www.gstatic.com/firebasejs/13.5.1/firebase-app-compat.js', 'https://www.gstatic.com/firebasejs/13.5.1/firebase-messaging-compat.js');
firebase.initializeApp(Object.fromEntries(new URL(location.href).searchParams));
firebase.messaging();
