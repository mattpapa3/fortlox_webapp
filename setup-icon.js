const fs = require('fs');
const path = require('path');

const faviconPath = path.join(__dirname, 'app', 'favicon.ico');
const sourceIconPath = path.join(__dirname, 'public', 'assets', 'fortlox-new-logo.png');
const targetIconPath = path.join(__dirname, 'app', 'icon.png');

try {
  if (fs.existsSync(faviconPath)) {
    fs.unlinkSync(faviconPath);
    console.log('Removed default app/favicon.ico');
  }
  if (fs.existsSync(sourceIconPath)) {
    fs.copyFileSync(sourceIconPath, targetIconPath);
    console.log('Copied fortlox-new-logo.png to app/icon.png');
  } else {
    console.error('Source icon not found at:', sourceIconPath);
  }
} catch (err) {
  console.error('Error setting up icon:', err);
}
