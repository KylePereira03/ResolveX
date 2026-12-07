const fs = require('fs');
const path = require('path');

const UPLOAD_DIR = path.join(__dirname, '..', 'uploads');

// Best-effort cleanup of an uploaded file. A failure to delete should never break the request.
function removeUpload(file) {
  if (!file) return;
  fs.unlink(file.path, (err) => {
    if (err) console.error('Could not remove upload:', err.message);
  });
}

// Send a stored attachment to the browser under its original filename.
// If the file is missing from disk, show a normal error page instead of a raw stack trace.
function sendAttachment(res, storedName, originalName) {
  // basename() makes sure a bad value in the database can never point outside uploads/
  const fullPath = path.join(UPLOAD_DIR, path.basename(storedName));
  res.download(fullPath, originalName, (err) => {
    if (err && !res.headersSent) {
      console.error('Attachment download failed:', err.message);
      res.status(404).render('error', {
        title: 'Not Found',
        message: 'The attachment could not be found.',
      });
    }
  });
}

module.exports = { removeUpload, sendAttachment };
