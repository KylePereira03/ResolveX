const express = require('express');
const { requireStudent } = require('../middleware/auth');
const pool = require('../db');
const upload = require('../middleware/upload');
const { asString, toPositiveInt, validateIdParam } = require('../utils/validate');
const { removeUpload, sendAttachment } = require('../utils/attachments');
const router = express.Router();

// Limits for the complaint form (title matches the VARCHAR(200) column in schema.sql)
const MAX_TITLE_LENGTH = 200;
const MAX_DESCRIPTION_LENGTH = 5000;

router.use(requireStudent);
router.param('id', validateIdParam);

// Dashboard — counts by status + recent complaints
router.get('/dashboard', async (req, res) => {
  const studentId = req.session.user.id;

  try {
    const countsResult = await pool.query(
      `SELECT status, COUNT(*) AS count
       FROM complaints
       WHERE student_id = $1
       GROUP BY status`,
      [studentId]
    );

    // Turn [{status: 'Submitted', count: '2'}, ...] into { Submitted: 2, ... }
    const counts = {};
    countsResult.rows.forEach(row => {
      counts[row.status] = parseInt(row.count, 10);
    });

    const recentResult = await pool.query(
      `SELECT id, title, status
       FROM complaints
       WHERE student_id = $1
       ORDER BY created_at DESC
       LIMIT 5`,
      [studentId]
    );

    res.render('student/dashboard', {
      counts,
      recentComplaints: recentResult.rows,
    });
  } catch (err) {
    console.error(err);
    res.status(500).render('error', { title: 'Error', message: 'Could not load the dashboard.' });
  }
});

// Submit-complaint form
router.get('/complaints/new', async (req, res) => {
  try {
    const categories = await pool.query('SELECT id, name FROM categories WHERE active = true ORDER BY name');
    res.render('student/submit', { categories: categories.rows, message: null });
  } catch (err) {
    console.error(err);
    res.status(500).render('error', { title: 'Error', message: 'Could not load the form.' });
  }
});

router.post('/complaints', (req, res, next) => {
  upload.single('attachment')(req, res, (err) => {
    if (err) {
      // Only show messages we wrote or multer's own; anything else (e.g. a disk error)
      // could contain server file paths, so log it and show a generic message.
      let text;
      if (err.code === 'LIMIT_FILE_SIZE') {
        text = 'That file is too large. The maximum size is 5 MB.';
      } else if (err.code === 'INVALID_FILE_TYPE' || err.name === 'MulterError') {
        text = err.message;
      } else {
        console.error(err);
        text = 'Could not upload the file. Please try again.';
      }
      return renderSubmitError(req, res, text);
    }
    next();
  });
}, async (req, res) => {
  const title = asString(req.body.title).trim();
  const description = asString(req.body.description).trim();
  const categoryId = toPositiveInt(req.body.category_id);
  const studentId = req.session.user.id;

  if (!categoryId || !title || !description) {
    // Clean up an uploaded file if the rest of the form is invalid
    removeUpload(req.file);
    return renderSubmitError(req, res, 'All fields are required.');
  }
  if (title.length > MAX_TITLE_LENGTH) {
    removeUpload(req.file);
    return renderSubmitError(req, res, `The title must be ${MAX_TITLE_LENGTH} characters or fewer.`);
  }
  if (description.length > MAX_DESCRIPTION_LENGTH) {
    removeUpload(req.file);
    return renderSubmitError(req, res, `The description must be ${MAX_DESCRIPTION_LENGTH} characters or fewer.`);
  }

  try {
    // The dropdown only offers active categories, but the form can be posted by hand
    const category = await pool.query(
      'SELECT id FROM categories WHERE id = $1 AND active = true',
      [categoryId]
    );
    if (category.rows.length === 0) {
      removeUpload(req.file);
      return renderSubmitError(req, res, 'Please choose a valid category.');
    }

    const attachmentPath = req.file ? req.file.filename : null;
    const attachmentOriginalName = req.file ? req.file.originalname : null;

    // The complaint and its first history row are saved together or not at all
    const newComplaintId = await pool.withTransaction(async (client) => {
      const result = await client.query(
        `INSERT INTO complaints (student_id, category_id, title, description, attachment_path, attachment_original_name)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id, status`,
        [studentId, categoryId, title, description, attachmentPath, attachmentOriginalName]
      );
      const newComplaint = result.rows[0];

      await client.query(
        `INSERT INTO complaint_history (complaint_id, changed_by, old_status, new_status, comment)
         VALUES ($1, $2, NULL, $3, 'Complaint submitted by student.')`,
        [newComplaint.id, studentId, newComplaint.status]
      );
      return newComplaint.id;
    });

    res.redirect(`/student/complaints/${newComplaintId}?submitted=1`);
  } catch (err) {
    console.error(err);
    removeUpload(req.file);
    await renderSubmitError(req, res, 'Something went wrong. Please try again.', 500);
  }
});

// Re-renders the form with an error. It handles its own failures, because callers can't
// await it (e.g. inside the multer callback) and an unhandled rejection can crash Node.
async function renderSubmitError(req, res, text, status = 400) {
  try {
    const categories = await pool.query('SELECT id, name FROM categories WHERE active = true ORDER BY name');
    res.status(status).render('student/submit', {
      categories: categories.rows,
      message: { type: 'error', text },
      formData: req.body,
    });
  } catch (err) {
    console.error(err);
    res.status(500).render('error', { title: 'Error', message: 'Could not load the form.' });
  }
}

// My Complaints — real version
router.get('/complaints', async (req, res) => {
  const studentId = req.session.user.id;

  try {
    const result = await pool.query(
      `SELECT c.id, c.title, c.status, c.created_at, cat.name AS category_name
       FROM complaints c
       JOIN categories cat ON cat.id = c.category_id
       WHERE c.student_id = $1
       ORDER BY c.created_at DESC`,
      [studentId]
    );

    res.render('student/my-complaints', { complaints: result.rows });
  } catch (err) {
    console.error(err);
    res.status(500).render('error', { title: 'Error', message: 'Could not load your complaints.' });
  }
});

// Complaint details
router.get('/complaints/:id', async (req, res) => {
  const studentId = req.session.user.id;
  const complaintId = req.params.id;

  try {
    const result = await pool.query(
      `SELECT c.*, cat.name AS category_name
       FROM complaints c
       JOIN categories cat ON cat.id = c.category_id
       WHERE c.id = $1 AND c.student_id = $2`,
      [complaintId, studentId]
    );

    if (result.rows.length === 0) {
      return res.status(404).render('error', {
        title: 'Not Found',
        message: 'That complaint does not exist or does not belong to you.',
      });
    }

    const commentsResult = await pool.query(
      `SELECT c.*, u.full_name AS author_name
       FROM comments c
       JOIN users u ON u.id = c.author_id
       WHERE c.complaint_id = $1
       ORDER BY c.created_at ASC`,
      [complaintId]
    );

    res.render('student/complaint-details', {
      complaint: result.rows[0],
      comments: commentsResult.rows,
      submitted: req.query.submitted === '1',
    });
  } catch (err) {
    console.error(err);
    res.status(500).render('error', { title: 'Error', message: 'Could not load the complaint.' });
  }
});

// Post a comment on my own complaint
router.post('/complaints/:id/comments', async (req, res) => {
  const studentId = req.session.user.id;
  const complaintId = req.params.id;
  const message = asString(req.body.message).trim().slice(0, 1000);

  if (!message) {
    return res.redirect(`/student/complaints/${complaintId}`);
  }

  try {
    // Confirm this complaint actually belongs to this student before allowing a comment
    const ownsIt = await pool.query(
      'SELECT id FROM complaints WHERE id = $1 AND student_id = $2',
      [complaintId, studentId]
    );

    if (ownsIt.rows.length === 0) {
      return res.status(404).render('error', { title: 'Not Found', message: 'That complaint does not exist or does not belong to you.' });
    }

    await pool.query(
      `INSERT INTO comments (complaint_id, author_id, author_role, message)
       VALUES ($1, $2, 'student', $3)`,
      [complaintId, studentId, message]
    );

    res.redirect(`/student/complaints/${complaintId}#comment-list`);
  } catch (err) {
    console.error(err);
    res.status(500).render('error', { title: 'Error', message: 'Could not post your comment.' });
  }
});

// Download an attachment — only if it belongs to the logged-in student
router.get('/complaints/:id/attachment', async (req, res) => {
  const studentId = req.session.user.id;
  const complaintId = req.params.id;

  try {
    const result = await pool.query(
      `SELECT attachment_path, attachment_original_name
       FROM complaints
       WHERE id = $1 AND student_id = $2`,
      [complaintId, studentId]
    );

    if (result.rows.length === 0 || !result.rows[0].attachment_path) {
      return res.status(404).render('error', {
        title: 'Not Found',
        message: 'No attachment found for that complaint.',
      });
    }

    const { attachment_path, attachment_original_name } = result.rows[0];

    sendAttachment(res, attachment_path, attachment_original_name);
  } catch (err) {
    console.error(err);
    res.status(500).render('error', { title: 'Error', message: 'Could not download the file.' });
  }
});

module.exports = router;