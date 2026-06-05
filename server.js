require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const multer = require('multer');
const cors = require('cors');
const path = require('path');
const { Readable } = require('stream');
const { ObjectId, GridFSBucket } = require('mongodb');

const app = express();
const PORT = process.env.PORT || 5000;
const MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/file_uploader';
const MAX_FILE_SIZE_MB = parseInt(process.env.MAX_FILE_SIZE_MB || '50', 10);

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// MongoDB Connection
mongoose.connect(MONGO_URI)
  .then(() => {
    console.log('Successfully connected to MongoDB.');
  })
  .catch((err) => {
    console.error('MongoDB connection error:', err);
  });

// GridFS Bucket reference
let bucket;
mongoose.connection.once('open', () => {
  bucket = new GridFSBucket(mongoose.connection.db, {
    bucketName: 'uploads'
  });
  console.log('GridFS Bucket initialized.');
});

// Configure Multer
const storage = multer.memoryStorage();
const upload = multer({
  storage,
  limits: { fileSize: MAX_FILE_SIZE_MB * 1024 * 1024 }
});

// Helper check database and bucket ready
const checkDbReady = (req, res, next) => {
  if (!mongoose.connection.readyState || !bucket) {
    return res.status(503).json({ error: 'Database connection is not ready yet. Please try again in a few seconds.' });
  }
  next();
};

/**
 * @route   POST /api/files/upload
 * @desc    Upload file to GridFS
 */
app.post('/api/files/upload', checkDbReady, upload.single('file'), (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'Please select a file to upload.' });
    }

    // Prepare readable stream from buffer
    const readableStream = new Readable();
    readableStream.push(req.file.buffer);
    readableStream.push(null);

    // Create a write stream into GridFS
    const uploadStream = bucket.openUploadStream(req.file.originalname, {
      contentType: req.file.mimetype,
      metadata: {
        originalName: req.file.originalname,
        size: req.file.size
      }
    });

    readableStream.pipe(uploadStream)
      .on('error', (err) => {
        next(err);
      })
      .on('finish', () => {
        res.status(201).json({
          message: 'File uploaded successfully!',
          file: {
            id: uploadStream.id,
            filename: req.file.originalname,
            contentType: req.file.mimetype,
            size: req.file.size
          }
        });
      });

  } catch (err) {
    next(err);
  }
});

/**
 * @route   GET /api/files
 * @desc    List all uploaded files (metadata only)
 */
app.get('/api/files', checkDbReady, async (req, res, next) => {
  try {
    const files = await bucket.find({}).sort({ uploadDate: -1 }).toArray();
    res.json(files);
  } catch (err) {
    next(err);
  }
});

/**
 * @route   GET /api/files/:id
 * @desc    Get metadata for a specific file
 */
app.get('/api/files/:id', checkDbReady, async (req, res, next) => {
  try {
    const fileId = req.params.id;
    if (!ObjectId.isValid(fileId)) {
      return res.status(400).json({ error: 'Invalid file ID format.' });
    }

    const files = await bucket.find({ _id: new ObjectId(fileId) }).toArray();
    if (files.length === 0) {
      return res.status(404).json({ error: 'File not found.' });
    }

    res.json(files[0]);
  } catch (err) {
    next(err);
  }
});

/**
 * @route   GET /api/files/:id/download
 * @desc    Download/Stream a file by ID
 */
app.get('/api/files/:id/download', checkDbReady, async (req, res, next) => {
  try {
    const fileId = req.params.id;
    if (!ObjectId.isValid(fileId)) {
      return res.status(400).json({ error: 'Invalid file ID format.' });
    }

    const id = new ObjectId(fileId);
    const files = await bucket.find({ _id: id }).toArray();
    if (files.length === 0) {
      return res.status(404).json({ error: 'File not found.' });
    }

    const file = files[0];
    
    // Set headers
    res.set({
      'Content-Type': file.contentType || 'application/octet-stream',
      'Content-Length': file.length
    });

    // Support viewing file inline (like images/PDFs/media) if specified, otherwise default to download
    const inline = req.query.inline === 'true';
    if (inline) {
      res.set('Content-Disposition', `inline; filename="${encodeURIComponent(file.filename)}"`);
    } else {
      res.set('Content-Disposition', `attachment; filename="${encodeURIComponent(file.filename)}"`);
    }

    // Stream from GridFS to response
    const downloadStream = bucket.openDownloadStream(id);
    downloadStream.on('error', (err) => {
      // If stream fails mid-way
      if (!res.headersSent) {
        res.status(500).json({ error: 'Error reading file stream.' });
      }
    });

    downloadStream.pipe(res);
  } catch (err) {
    next(err);
  }
});

/**
 * @route   DELETE /api/files/:id
 * @desc    Delete a file by ID
 */
app.delete('/api/files/:id', checkDbReady, async (req, res, next) => {
  try {
    const fileId = req.params.id;
    if (!ObjectId.isValid(fileId)) {
      return res.status(400).json({ error: 'Invalid file ID format.' });
    }

    const id = new ObjectId(fileId);
    const files = await bucket.find({ _id: id }).toArray();
    if (files.length === 0) {
      return res.status(404).json({ error: 'File not found.' });
    }

    await bucket.delete(id);
    res.json({ message: 'File deleted successfully!' });
  } catch (err) {
    next(err);
  }
});

// Root route redirect to serve front-end (though express.static does this automatically, this is a fallback)
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Error handling middleware
app.use((err, req, res, next) => {
  console.error('Unhandled error:', err);

  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ error: `File size exceeds the limit of ${MAX_FILE_SIZE_MB}MB.` });
    }
    return res.status(400).json({ error: err.message });
  }

  res.status(err.status || 500).json({
    error: err.message || 'An unexpected error occurred on the server.'
  });
});

// Start Server
app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
