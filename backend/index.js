const express = require('express');
const cors = require('cors');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');

const app = express();
const PORT = process.env.PORT || 4000;
const JWT_SECRET = process.env.JWT_SECRET || 'supersecretkey';

app.use(cors({ origin: 'http://localhost:3000', credentials: true }));
app.use(express.json());

// In-memory data stores (for demo purposes only)
let users = []; // { id, username, passwordHash, followers: Set<userId>, following: Set<userId> }
let posts = []; // { id, userId, imageUrl, caption, likes: Set<userId>, comments: [{ id, userId, text, createdAt }], createdAt }

let nextUserId = 1;
let nextPostId = 1;
let nextCommentId = 1;

// Helpers
function createToken(user) {
  return jwt.sign({ id: user.id, username: user.username }, JWT_SECRET, {
    expiresIn: '7d',
  });
}

function authMiddleware(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ message: 'Authorization header missing' });
  }
  const token = authHeader.split(' ')[1];
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    const user = users.find((u) => u.id === decoded.id);
    if (!user) {
      return res.status(401).json({ message: 'User not found' });
    }
    req.user = user;
    next();
  } catch (err) {
    return res.status(401).json({ message: 'Invalid or expired token' });
  }
}

// Auth routes
app.post('/api/auth/signup', async (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) {
    return res.status(400).json({ message: 'Username and password are required' });
  }
  const existing = users.find((u) => u.username === username);
  if (existing) {
    return res.status(400).json({ message: 'Username already taken' });
  }
  const passwordHash = await bcrypt.hash(password, 10);
  const user = {
    id: nextUserId++,
    username,
    passwordHash,
    followers: new Set(),
    following: new Set(),
  };
  users.push(user);
  const token = createToken(user);
  res.json({
    token,
    user: {
      id: user.id,
      username: user.username,
      followersCount: user.followers.size,
      followingCount: user.following.size,
    },
  });
});

app.post('/api/auth/login', async (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) {
    return res.status(400).json({ message: 'Username and password are required' });
  }
  const user = users.find((u) => u.username === username);
  if (!user) {
    return res.status(400).json({ message: 'Invalid credentials' });
  }
  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) {
    return res.status(400).json({ message: 'Invalid credentials' });
  }
  const token = createToken(user);
  res.json({
    token,
    user: {
      id: user.id,
      username: user.username,
      followersCount: user.followers.size,
      followingCount: user.following.size,
    },
  });
});

// Follow system
app.post('/api/users/:id/follow', authMiddleware, (req, res) => {
  const targetId = parseInt(req.params.id, 10);
  if (req.user.id === targetId) {
    return res.status(400).json({ message: 'You cannot follow yourself' });
  }
  const targetUser = users.find((u) => u.id === targetId);
  if (!targetUser) {
    return res.status(404).json({ message: 'User not found' });
  }
  if (req.user.following.has(targetId)) {
    return res.status(400).json({ message: 'Already following' });
  }
  req.user.following.add(targetId);
  targetUser.followers.add(req.user.id);
  res.json({ message: 'Followed successfully' });
});

app.post('/api/users/:id/unfollow', authMiddleware, (req, res) => {
  const targetId = parseInt(req.params.id, 10);
  if (req.user.id === targetId) {
    return res.status(400).json({ message: 'You cannot unfollow yourself' });
  }
  const targetUser = users.find((u) => u.id === targetId);
  if (!targetUser) {
    return res.status(404).json({ message: 'User not found' });
  }
  if (!req.user.following.has(targetId)) {
    return res.status(400).json({ message: 'Not following' });
  }
  req.user.following.delete(targetId);
  targetUser.followers.delete(req.user.id);
  res.json({ message: 'Unfollowed successfully' });
});

// Get profile with counts and posts
app.get('/api/users/:id', authMiddleware, (req, res) => {
  const targetId = parseInt(req.params.id, 10);
  const targetUser = users.find((u) => u.id === targetId);
  if (!targetUser) {
    return res.status(404).json({ message: 'User not found' });
  }
  const userPosts = posts
    .filter((p) => p.userId === targetUser.id)
    .sort((a, b) => b.createdAt - a.createdAt)
    .map((p) => ({
      id: p.id,
      imageUrl: p.imageUrl,
      caption: p.caption,
      likesCount: p.likes.size,
      commentsCount: p.comments.length,
      createdAt: p.createdAt,
    }));

  res.json({
    id: targetUser.id,
    username: targetUser.username,
    followersCount: targetUser.followers.size,
    followingCount: targetUser.following.size,
    isFollowing: req.user.following.has(targetUser.id),
    posts: userPosts,
  });
});

// Post creation
app.post('/api/posts', authMiddleware, (req, res) => {
  const { imageUrl, caption } = req.body;
  if (!imageUrl || !caption) {
    return res.status(400).json({ message: 'Image URL and caption are required' });
  }
  const post = {
    id: nextPostId++,
    userId: req.user.id,
    imageUrl,
    caption,
    likes: new Set(),
    comments: [],
    createdAt: Date.now(),
  };
  posts.push(post);
  res.status(201).json({
    id: post.id,
    userId: post.userId,
    imageUrl: post.imageUrl,
    caption: post.caption,
    likesCount: post.likes.size,
    commentsCount: post.comments.length,
    createdAt: post.createdAt,
  });
});

// Get single post with details
app.get('/api/posts/:id', authMiddleware, (req, res) => {
  const postId = parseInt(req.params.id, 10);
  const post = posts.find((p) => p.id === postId);
  if (!post) {
    return res.status(404).json({ message: 'Post not found' });
  }
  const author = users.find((u) => u.id === post.userId);
  res.json({
    id: post.id,
    imageUrl: post.imageUrl,
    caption: post.caption,
    createdAt: post.createdAt,
    author: author
      ? {
          id: author.id,
          username: author.username,
        }
      : null,
    likesCount: post.likes.size,
    likedByUser: post.likes.has(req.user.id),
    comments: post.comments.map((c) => {
      const cUser = users.find((u) => u.id === c.userId);
      return {
        id: c.id,
        text: c.text,
        createdAt: c.createdAt,
        user: cUser
          ? {
              id: cUser.id,
              username: cUser.username,
            }
          : null,
      };
    }),
  });
});

// Like / Unlike
app.post('/api/posts/:id/like', authMiddleware, (req, res) => {
  const postId = parseInt(req.params.id, 10);
  const post = posts.find((p) => p.id === postId);
  if (!post) {
    return res.status(404).json({ message: 'Post not found' });
  }
  post.likes.add(req.user.id);
  res.json({ message: 'Liked', likesCount: post.likes.size });
});

app.post('/api/posts/:id/unlike', authMiddleware, (req, res) => {
  const postId = parseInt(req.params.id, 10);
  const post = posts.find((p) => p.id === postId);
  if (!post) {
    return res.status(404).json({ message: 'Post not found' });
  }
  post.likes.delete(req.user.id);
  res.json({ message: 'Unliked', likesCount: post.likes.size });
});

// Comments
app.post('/api/posts/:id/comments', authMiddleware, (req, res) => {
  const postId = parseInt(req.params.id, 10);
  const { text } = req.body;
  if (!text) {
    return res.status(400).json({ message: 'Text is required' });
  }
  const post = posts.find((p) => p.id === postId);
  if (!post) {
    return res.status(404).json({ message: 'Post not found' });
  }
  const comment = {
    id: nextCommentId++,
    userId: req.user.id,
    text,
    createdAt: Date.now(),
  };
  post.comments.push(comment);
  res.status(201).json({
    id: comment.id,
    text: comment.text,
    createdAt: comment.createdAt,
    user: {
      id: req.user.id,
      username: req.user.username,
    },
  });
});

// Feed - posts from users the logged-in user follows (and their own posts)
app.get('/api/feed', authMiddleware, (req, res) => {
  const followingIds = new Set(req.user.following);
  followingIds.add(req.user.id);
  const feedPosts = posts
    .filter((p) => followingIds.has(p.userId))
    .sort((a, b) => b.createdAt - a.createdAt)
    .map((p) => {
      const author = users.find((u) => u.id === p.userId);
      return {
        id: p.id,
        imageUrl: p.imageUrl,
        caption: p.caption,
        createdAt: p.createdAt,
        author: author
          ? {
              id: author.id,
              username: author.username,
            }
          : null,
        likesCount: p.likes.size,
        likedByUser: p.likes.has(req.user.id),
        commentsCount: p.comments.length,
      };
    });
  res.json(feedPosts);
});

app.get('/', (req, res) => {
  res.send('Mini Instagram backend is running');
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});


