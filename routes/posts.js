const express = require('express');
const mongoose = require('mongoose');
const Post = require('../models/Post');

const router = express.Router();

// All routes below require a logged-in user
router.use((req, res, next) => {
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Not logged in' });
  }
  next();
});

// GET /api/posts — all posts, newest first
router.get('/posts', async (req, res) => {
  try {
    const posts = await Post.find().sort({ createdAt: -1 }).lean();
    const userId = req.session.userId;

    const result = posts.map((p) => ({
      id: p._id,
      content: p.content,
      authorId: p.author.toString(),
      authorName: p.authorName,
      isAuthor: p.author.toString() === userId,
      upvoteCount: p.upvotes.length,
      hasUpvoted: p.upvotes.some((u) => u.toString() === userId),
      comments: p.comments.map((c) => ({
        id: c._id,
        authorId: c.author.toString(),
        authorName: c.authorName,
        content: c.content,
        isAuthor: c.author.toString() === userId,
        createdAt: c.createdAt
      })),
      createdAt: p.createdAt
    }));

    res.json(result);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// POST /api/posts — create a post
router.post('/posts', async (req, res) => {
  try {
    const { content } = req.body;
    if (!content || !content.trim()) {
      return res.status(400).json({ error: 'Content is required' });
    }

    const post = await Post.create({
      author: req.session.userId,
      authorName: req.session.username,
      content: content.trim()
    });

    res.status(201).json({ id: post._id });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// PUT /api/posts/:id — edit (author only)
router.put('/posts/:id', async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid post id' });
    }

    const post = await Post.findById(req.params.id);
    if (!post) {
      return res.status(404).json({ error: 'Post not found' });
    }
    if (post.author.toString() !== req.session.userId) {
      return res.status(403).json({ error: 'You can only edit your own posts' });
    }

    const { content } = req.body;
    if (!content || !content.trim()) {
      return res.status(400).json({ error: 'Content is required' });
    }

    post.content = content.trim();
    await post.save();

    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// DELETE /api/posts/:id — delete a post (author only)
router.delete('/posts/:id', async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid post id' });
    }

    const post = await Post.findById(req.params.id);
    if (!post) {
      return res.status(404).json({ error: 'Post not found' });
    }
    if (post.author.toString() !== req.session.userId) {
      return res.status(403).json({ error: 'You can only delete your own posts' });
    }

    await Post.deleteOne({ _id: post._id });

    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// POST /api/posts/:id/comments — add a comment
router.post('/posts/:id/comments', async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid post id' });
    }

    const { content } = req.body;
    if (!content || !content.trim()) {
      return res.status(400).json({ error: 'Comment content is required' });
    }

    const post = await Post.findById(req.params.id);
    if (!post) {
      return res.status(404).json({ error: 'Post not found' });
    }

    post.comments.push({
      author: req.session.userId,
      authorName: req.session.username,
      content: content.trim()
    });
    await post.save();

    res.status(201).json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// DELETE /api/posts/:postId/comments/:commentId — delete a comment (comment author only)
router.delete('/posts/:postId/comments/:commentId', async (req, res) => {
  try {
    if (
      !mongoose.isValidObjectId(req.params.postId) ||
      !mongoose.isValidObjectId(req.params.commentId)
    ) {
      return res.status(400).json({ error: 'Invalid id' });
    }

    const post = await Post.findById(req.params.postId);
    if (!post) {
      return res.status(404).json({ error: 'Post not found' });
    }

    const comment = post.comments.id(req.params.commentId);
    if (!comment) {
      return res.status(404).json({ error: 'Comment not found' });
    }
    if (comment.author.toString() !== req.session.userId) {
      return res.status(403).json({ error: 'You can only delete your own comments' });
    }

    comment.deleteOne();
    await post.save();

    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// POST /api/posts/:id/upvote — toggle upvote
router.post('/posts/:id/upvote', async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid post id' });
    }

    const post = await Post.findById(req.params.id);
    if (!post) {
      return res.status(404).json({ error: 'Post not found' });
    }

    const userId = req.session.userId;
    const idx = post.upvotes.findIndex((u) => u.toString() === userId);
    if (idx >= 0) {
      post.upvotes.splice(idx, 1);
    } else {
      post.upvotes.push(userId);
    }
    await post.save();

    res.json({
      upvoteCount: post.upvotes.length,
      hasUpvoted: idx < 0
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// GET /api/leaderboard — total upvotes per user, sorted descending
router.get('/leaderboard', async (req, res) => {
  try {
    const rows = await Post.aggregate([
      {
        $group: {
          _id: '$author',
          authorName: { $first: '$authorName' },
          totalUpvotes: { $sum: { $size: '$upvotes' } },
          postCount: { $sum: 1 }
        }
      },
      { $sort: { totalUpvotes: -1, authorName: 1 } }
    ]);

    res.json(
      rows.map((r) => ({
        authorId: r._id,
        authorName: r.authorName,
        totalUpvotes: r.totalUpvotes,
        postCount: r.postCount
      }))
    );
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;