/*
 * הגדרות חיבור ל-Firebase.
 * כל עוד apiKey נשאר "YOUR_API_KEY" האתר עובד במצב מקומי:
 * הנתונים נשמרים רק בדפדפן הנוכחי, בלי התחברות.
 *
 * ההוראות המלאות נמצאות בקובץ README.md.
 * הערכים כאן אינם סודיים (Firebase מיועד לחשוף אותם באתר);
 * מה שמגן על הנתונים הם חוקי האבטחה בקובץ firestore.rules.
 */
window.KAMA_CONFIG = {
  firebase: {
    apiKey: "YOUR_API_KEY",
    authDomain: "YOUR_PROJECT.firebaseapp.com",
    projectId: "YOUR_PROJECT",
    storageBucket: "YOUR_PROJECT.appspot.com",
    messagingSenderId: "",
    appId: ""
  },

  // שיטות הכניסה שיוצגו במסך ההתחברות: "phone" (קוד SMS) ו/או "google"
  authMethods: ["phone", "google"],

  // מנהלות המערכת (רק הן רואות את מסך ניהול ההרשאות).
  // חשוב: אותם ערכים צריכים להופיע גם בקובץ firestore.rules – שם נאכפת ההרשאה בפועל.
  owners: {
    phones: ["+972500000000"],
    emails: ["your.name@gmail.com"]
  }
};
