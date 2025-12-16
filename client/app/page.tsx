/* Home page doubles as login / signup screen */
"use client";

import { useState } from "react";

const API_BASE = "http://localhost:4000/api";

type AuthUser = {
  id: number;
  username: string;
  followersCount: number;
  followingCount: number;
};

type PostSummary = {
  id: number;
  imageUrl: string;
  caption: string;
  createdAt: number;
  author: { id: number; username: string } | null;
  likesCount: number;
  likedByUser: boolean;
  commentsCount: number;
};

type Comment = {
  id: number;
  text: string;
  createdAt: number;
  user: { id: number; username: string } | null;
};

type Profile = {
  id: number;
  username: string;
  followersCount: number;
  followingCount: number;
  isFollowing: boolean;
  posts: {
    id: number;
    imageUrl: string;
    caption: string;
    likesCount: number;
    commentsCount: number;
    createdAt: number;
  }[];
};

export default function Home() {
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [feed, setFeed] = useState<PostSummary[]>([]);
  const [selectedPost, setSelectedPost] = useState<PostSummary | null>(null);
  const [postDetailComments, setPostDetailComments] = useState<Comment[]>([]);
  const [newComment, setNewComment] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [caption, setCaption] = useState("");
  const [profile, setProfile] = useState<Profile | null>(null);
  const [_profileUserId, setProfileUserId] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const authedFetch = async (path: string, options: RequestInit = {}) => {
    if (!token) throw new Error("Not authenticated");
    const res = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
        ...(options.headers || {}),
      },
    });
    if (!res.ok) {
      const body = (await res.json().catch(() => null)) as { message?: string } | null;
      throw new Error(body?.message || `Request failed (${res.status})`);
    }
    return res;
  };

  const handleAuth = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await fetch(`${API_BASE}/auth/${mode === "login" ? "login" : "signup"}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const data = (await res.json()) as {
        token: string;
        user: AuthUser;
        message?: string;
      };
      if (!res.ok) {
        setError(data?.message || "Authentication failed");
        return;
      }
      setToken(data.token);
      setUser(data.user);
      setUsername("");
      setPassword("");
      await loadFeed(data.token);
      await loadProfile(data.user.id, data.token);
    } catch (err: any) {
      setError(err.message || "Something went wrong");
    } finally {
      setLoading(false);
    }
  };

  const loadFeed = async (tkn?: string) => {
    try {
      const useToken = tkn ?? token;
      if (!useToken) return;
      const res = await fetch(`${API_BASE}/feed`, {
        headers: { Authorization: `Bearer ${useToken}` },
      });
      if (!res.ok) return;
      const data = (await res.json()) as PostSummary[];
      setFeed(data);
      if (data.length > 0) {
        setSelectedPost(data[0]);
        await loadPostDetail(data[0].id, useToken);
      } else {
        setSelectedPost(null);
        setPostDetailComments([]);
      }
    } catch {
      // ignore
    }
  };

  const loadProfile = async (userId: number, tkn?: string) => {
    try {
      const useToken = tkn ?? token;
      if (!useToken) return;
      const res = await fetch(`${API_BASE}/users/${userId}`, {
        headers: { Authorization: `Bearer ${useToken}` },
      });
      if (!res.ok) return;
      const data = (await res.json()) as Profile;
      setProfile(data);
      setProfileUserId(userId);
    } catch {
      // ignore
    }
  };

  const loadPostDetail = async (postId: number, tkn?: string) => {
    try {
      const useToken = tkn ?? token;
      if (!useToken) return;
      const res = await fetch(`${API_BASE}/posts/${postId}`, {
        headers: { Authorization: `Bearer ${useToken}` },
      });
      if (!res.ok) return;
      const data = (await res.json()) as {
        id: number;
        imageUrl: string;
        caption: string;
        createdAt: number;
        author: { id: number; username: string } | null;
        likesCount: number;
        likedByUser: boolean;
        comments: Comment[];
      };
      setSelectedPost((prev) =>
        prev && prev.id === data.id
          ? {
              ...prev,
              likesCount: data.likesCount,
              likedByUser: data.likedByUser,
              commentsCount: data.comments.length,
            }
          : prev
      );
      setPostDetailComments(data.comments);
    } catch {
      // ignore
    }
  };

  const handleCreatePost = async () => {
    if (!imageUrl || !caption) {
      setError("Image URL and caption are required");
      return;
    }
    try {
      setLoading(true);
      setError(null);
      const res = await authedFetch("/posts", {
        method: "POST",
        body: JSON.stringify({ imageUrl, caption }),
      });
      const created = (await res.json()) as {
        id: number;
        userId: number;
        imageUrl: string;
        caption: string;
        likesCount: number;
        commentsCount: number;
        createdAt: number;
      };
      setImageUrl("");
      setCaption("");
      await loadFeed();
      if (user) {
        await loadProfile(user.id);
      }
      setSelectedPost((prev) => prev ?? created);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to create post";
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  const toggleLike = async (postId: number, liked: boolean) => {
    try {
      await authedFetch(`/posts/${postId}/${liked ? "unlike" : "like"}`, {
        method: "POST",
      });
      await loadFeed();
      if (selectedPost && selectedPost.id === postId) {
        await loadPostDetail(postId);
      }
    } catch {
      // ignore
    }
  };

  const submitComment = async () => {
    if (!selectedPost || !newComment.trim()) return;
    try {
      const res = await authedFetch(`/posts/${selectedPost.id}/comments`, {
        method: "POST",
        body: JSON.stringify({ text: newComment.trim() }),
      });
      const created = (await res.json()) as Comment;
      setPostDetailComments((prev) => [...prev, created]);
      setNewComment("");
      setSelectedPost((prev) =>
        prev ? { ...prev, commentsCount: prev.commentsCount + 1 } : prev
      );
    } catch {
      // ignore
    }
  };

  const viewProfile = async (userId: number) => {
    await loadProfile(userId);
  };

  const toggleFollow = async () => {
    if (!profile) return;
    try {
      await authedFetch(
        `/users/${profile.id}/${profile.isFollowing ? "unfollow" : "follow"}`,
        { method: "POST" }
      );
      await loadProfile(profile.id);
    } catch {
      // ignore
    }
  };

  const logout = () => {
    setToken(null);
    setUser(null);
    setFeed([]);
    setSelectedPost(null);
    setPostDetailComments([]);
    setProfile(null);
    setProfileUserId(null);
  };

  if (!token || !user) {
    return (
      <div className="auth-layout">
        <div className="auth-hero">
          <div className="auth-hero-inner">
            <div className="auth-hero-header">
              <div className="auth-hero-highlight">
                <span className="badge-dot" />
                Live social feed demo
              </div>
              <h1 style={{ marginTop: "0.8rem", fontSize: "1.35rem" }}>
                Share visual moments in seconds.
              </h1>
              <p
                style={{
                  marginTop: "0.5rem",
                  fontSize: "0.85rem",
                  color: "rgba(226,232,240,0.8)",
                }}
              >
                This mini Instagram-style clone lets you sign up, follow other
                users, post images, like content, and comment in a clean,
                responsive UI.
              </p>
            </div>
            <div className="auth-hero-grid">
              <div className="auth-hero-card">
                <div className="muted-sm">01</div>
                <div style={{ marginTop: "0.35rem", fontSize: "0.85rem" }}>
                  Auth & Profiles
                </div>
                <div className="muted-sm" style={{ marginTop: "0.25rem" }}>
                  Signup, login, and profile stats (followers / following).
                </div>
              </div>
              <div className="auth-hero-card">
                <div className="muted-sm">02</div>
                <div style={{ marginTop: "0.35rem", fontSize: "0.85rem" }}>
                  Feed & Posts
                </div>
                <div className="muted-sm" style={{ marginTop: "0.25rem" }}>
                  Image posts with captions from people you follow.
                </div>
              </div>
              <div className="auth-hero-card">
                <div className="muted-sm">03</div>
                <div style={{ marginTop: "0.35rem", fontSize: "0.85rem" }}>
                  Likes & Comments
                </div>
                <div className="muted-sm" style={{ marginTop: "0.25rem" }}>
                  Interact in real time with likes and threaded comments.
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <div>
              <div className="card-title">
                {mode === "login" ? "Welcome back" : "Create your account"}
              </div>
              <div className="card-subtitle">
                {mode === "login"
                  ? "Log in to your MiniGram account."
                  : "Sign up to start sharing and following."}
              </div>
            </div>
            <div className="nav-tabs">
              <button
                className={`nav-tab ${mode === "login" ? "active" : ""}`}
                onClick={() => setMode("login")}
              >
                Login
              </button>
              <button
                className={`nav-tab ${mode === "signup" ? "active" : ""}`}
                onClick={() => setMode("signup")}
              >
                Sign up
              </button>
            </div>
          </div>

          <div className="field-stack">
            <div className="field">
              <label className="field-label">Username</label>
              <input
                className="field-input"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="e.g. johndoe"
              />
            </div>
            <div className="field">
              <label className="field-label">Password</label>
              <input
                className="field-input"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 4 characters"
              />
            </div>
          </div>

          {error && <div className="error-text">{error}</div>}

          <div style={{ marginTop: "1rem" }}>
            <button className="btn full" onClick={handleAuth} disabled={loading}>
              {loading
                ? "Please wait..."
                : mode === "login"
                ? "Log in"
                : "Create account"}
            </button>
          </div>

          <div style={{ marginTop: "0.75rem" }} className="muted-sm">
            Backend expected at{" "}
            <code style={{ fontSize: "0.75rem" }}>http://localhost:4000</code>{" "}
            — start it with <strong>npm run dev</strong> in the{" "}
            <code style={{ fontSize: "0.75rem" }}>backend</code> folder.
          </div>
        </div>
      </div>
    );
  }

  const formatTime = (timestamp: number) => {
    const diff = Date.now() - timestamp;
    const minutes = Math.floor(diff / (1000 * 60));
    if (minutes < 1) return "just now";
    if (minutes < 60) return `${minutes}m`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h`;
    const days = Math.floor(hours / 24);
    return `${days}d`;
  };

  const viewingOwnProfile = profile && user && profile.id === user.id;

  return (
    <div className="page-container">
      {/* Left: Feed & Create Post */}
      <div className="card">
        <div className="card-header">
          <div>
            <div className="card-title">Home Feed</div>
            <div className="card-subtitle">
              Posts from you and people you follow.
            </div>
          </div>
          <button className="btn-sm btn outline" onClick={logout}>
            Log out
          </button>
        </div>

        <div className="card" style={{ marginBottom: "1rem" }}>
          <div className="card-header">
            <div>
              <div className="card-title">Create a post</div>
              <div className="card-subtitle">
                Share an image and a short caption.
              </div>
            </div>
          </div>
          <div className="field-stack">
            <div className="field">
              <label className="field-label">Image URL</label>
              <input
                className="field-input"
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                placeholder="Paste any public image URL"
              />
            </div>
            <div className="field">
              <label className="field-label">Caption</label>
              <textarea
                className="field-textarea"
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="Say something about this moment..."
              />
            </div>
          </div>
          <div style={{ marginTop: "0.8rem" }}>
            <button
              className="btn full"
              onClick={handleCreatePost}
              disabled={loading}
            >
              {loading ? "Posting..." : "Post"}
            </button>
          </div>
        </div>

        <div>
          <div className="section-title">Recent posts</div>
          {feed.length === 0 ? (
            <div className="feed-empty">
              <div style={{ fontSize: "0.9rem", marginBottom: "0.15rem" }}>
                Your feed is empty.
              </div>
              <div className="muted-sm">
                Create a post or follow another user from their profile to see
                their posts here.
              </div>
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: "0.7rem" }}>
              {feed.map((post) => (
                <article
                  key={post.id}
                  className="post-card"
                  onClick={() => {
                    setSelectedPost(post);
                    loadPostDetail(post.id);
                  }}
                  style={{
                    cursor: "pointer",
                    border:
                      selectedPost && selectedPost.id === post.id
                        ? "1px solid rgba(96,165,250,0.9)"
                        : undefined,
                  }}
                >
                  <div className="post-header">
                    <div className="post-user">
                      <div className="avatar">
                        {post.author?.username
                          ?.slice(0, 2)
                          .toUpperCase() || "U"}
                      </div>
                      <div>
                        <div className="post-username">
                          {post.author?.username || "Unknown"}
                        </div>
                        <div className="post-meta">
                          {formatTime(post.createdAt)}
                        </div>
                      </div>
                    </div>
                    {post.author && (
                      <button
                        className="btn-sm btn ghost"
                        onClick={(e) => {
                          e.stopPropagation();
                          viewProfile(post.author!.id);
                        }}
                      >
                        View profile
                      </button>
                    )}
                  </div>

                  <div className="post-image-wrapper">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={post.imageUrl}
                      alt={post.caption}
                      className="post-image"
                    />
                  </div>

                  <div className="post-caption">{post.caption}</div>

                  <div className="post-footer">
                    <div className="post-stats">
                      <button
                        className="btn-sm btn ghost"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleLike(post.id, post.likedByUser);
                        }}
                      >
                        {post.likedByUser ? "♥ Liked" : "♡ Like"}
                      </button>
                      <span>{post.likesCount} likes</span>
                      <span>{post.commentsCount} comments</span>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Right: Post detail & profile */}
      <aside className="card">
        <div className="card-header">
          <div>
            <div className="card-title">Profile & details</div>
            <div className="card-subtitle">
              View your stats, someone&apos;s profile, or a post.
            </div>
          </div>
          {user && (
            <div className="pill">
              Signed in as <strong> @{user.username}</strong>
            </div>
          )}
        </div>

        {profile && (
          <section style={{ marginBottom: "1rem" }}>
            <div style={{ display: "flex", gap: "0.75rem", alignItems: "center" }}>
              <div className="avatar avatar-lg">
                {profile.username.slice(0, 2).toUpperCase()}
              </div>
              <div>
                <div className="post-username">@{profile.username}</div>
                <div className="muted-sm">
                  {profile.followersCount} followers · {profile.followingCount}{" "}
                  following
                </div>
              </div>
            </div>
            <div style={{ marginTop: "0.65rem", display: "flex", gap: "0.6rem" }}>
              {!viewingOwnProfile && (
                <button className="btn-sm btn" onClick={toggleFollow}>
                  {profile.isFollowing ? "Following" : "Follow"}
                </button>
              )}
              {!viewingOwnProfile && (
                <button
                  className="btn-sm btn outline"
                  onClick={() => user && loadProfile(user.id)}
                >
                  View my profile
                </button>
              )}
            </div>
            <div style={{ marginTop: "0.7rem" }}>
              <div className="muted-sm">Posts</div>
              <div className="chip-row">
                {profile.posts.length === 0 ? (
                  <span className="muted-sm">
                    {viewingOwnProfile
                      ? "You haven't posted yet."
                      : "No posts yet."}
                  </span>
                ) : (
                  profile.posts.map((p) => (
                    <button
                      key={p.id}
                      className="chip"
                      onClick={() => {
                        setSelectedPost({
                          id: p.id,
                          imageUrl: p.imageUrl,
                          caption: p.caption,
                          createdAt: p.createdAt,
                          author: { id: profile.id, username: profile.username },
                          likesCount: p.likesCount,
                          likedByUser: false,
                          commentsCount: p.commentsCount,
                        });
                        loadPostDetail(p.id);
                      }}
                    >
                      #{p.id}
                    </button>
                  ))
                )}
              </div>
            </div>
          </section>
        )}

        {selectedPost && (
          <section style={{ marginTop: profile ? "0.4rem" : 0 }}>
            <div className="section-title">Post detail</div>
            <article className="post-card">
              <div className="post-header">
                <div className="post-user">
                  <div className="avatar">
                    {selectedPost.author?.username
                      ?.slice(0, 2)
                      .toUpperCase() || "U"}
                  </div>
                  <div>
                    <div className="post-username">
                      {selectedPost.author?.username || "Unknown"}
                    </div>
                    <div className="post-meta">
                      {formatTime(selectedPost.createdAt)}
                    </div>
                  </div>
                </div>
                {selectedPost.author && (
                  <button
                    className="btn-sm btn ghost"
                    onClick={() => viewProfile(selectedPost.author!.id)}
                  >
                    Open profile
                  </button>
                )}
              </div>

              <div className="post-image-wrapper">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={selectedPost.imageUrl}
                  alt={selectedPost.caption}
                  className="post-image"
                />
              </div>

              <div className="post-caption">{selectedPost.caption}</div>

              <div className="post-footer">
                <div className="post-stats">
                  <button
                    className="btn-sm btn ghost"
                    onClick={() =>
                      toggleLike(selectedPost.id, selectedPost.likedByUser)
                    }
                  >
                    {selectedPost.likedByUser ? "♥ Liked" : "♡ Like"}
                  </button>
                  <span>{selectedPost.likesCount} likes</span>
                  <span>{selectedPost.commentsCount} comments</span>
                </div>
              </div>

              <div style={{ marginTop: "0.75rem" }}>
                <div className="section-title">Comments</div>
                <div className="comment-list">
                  {postDetailComments.length === 0 ? (
                    <div className="muted-sm">
                      No comments yet. Be the first to comment.
                    </div>
                  ) : (
                    postDetailComments.map((c) => (
                      <div key={c.id} className="comment-item">
                        <span className="comment-author">
                          {c.user?.username || "User"}
                        </span>
                        <span className="comment-text">{c.text}</span>
                        <span className="comment-time">
                          · {formatTime(c.createdAt)}
                        </span>
                      </div>
                    ))
                  )}
                </div>
                <div
                  className="field-row"
                  style={{ marginTop: "0.6rem", alignItems: "stretch" }}
                >
                  <input
                    className="field-input"
                    placeholder="Add a comment..."
                    value={newComment}
                    onChange={(e) => setNewComment(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        submitComment();
                      }
                    }}
                  />
                  <button className="btn-sm btn" onClick={submitComment}>
                    Post
                  </button>
                </div>
              </div>
            </article>
          </section>
        )}
      </aside>
    </div>
  );
}
