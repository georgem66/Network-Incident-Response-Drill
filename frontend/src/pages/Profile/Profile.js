import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Alert,
  Avatar,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Divider,
  Grid,
  LinearProgress,
  List,
  ListItem,
  ListItemText,
  Paper,
  TextField,
  Typography,
} from '@mui/material';
import {
  ArrowBack,
  CheckCircle,
  Email,
  EmojiEvents,
  Person,
  Refresh,
  Save,
  Security,
  Timer,
  TrendingUp,
} from '@mui/icons-material';
import toast from 'react-hot-toast';
import { formatDistanceToNow } from 'date-fns';
import { useAuth } from '../../contexts/AuthContext';
import { authService, scoresService, userService } from '../../services/api';

const formatTime = (totalSeconds) => {
  const safe = Math.max(0, Number(totalSeconds) || 0);
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
};

const Profile = () => {
  const { user, refreshUser } = useAuth();
  const navigate = useNavigate();
  const [stats, setStats] = useState(null);
  const [attempts, setAttempts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [profileForm, setProfileForm] = useState({ firstName: '', lastName: '' });
  const [savingProfile, setSavingProfile] = useState(false);
  const [passwordForm, setPasswordForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [savingPassword, setSavingPassword] = useState(false);

  useEffect(() => {
    setProfileForm({ firstName: user?.firstName || '', lastName: user?.lastName || '' });
  }, [user]);

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await scoresService.getUserScores();
      setStats(response.data.data.stats || {});
      setAttempts(response.data.data.attempts || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load your progress');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  const handleProfileSave = async (event) => {
    event.preventDefault();
    setSavingProfile(true);
    try {
      const payload = {};
      if (profileForm.firstName.trim()) payload.firstName = profileForm.firstName.trim();
      if (profileForm.lastName.trim()) payload.lastName = profileForm.lastName.trim();
      if (Object.keys(payload).length === 0) {
        toast.error('Enter a first or last name first');
        return;
      }
      await userService.updateProfile(payload);
      await refreshUser();
      toast.success('Profile updated');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not update profile');
    } finally {
      setSavingProfile(false);
    }
  };

  const handlePasswordChange = async (event) => {
    event.preventDefault();
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      toast.error('New passwords do not match');
      return;
    }
    setSavingPassword(true);
    try {
      await authService.changePassword({
        currentPassword: passwordForm.currentPassword,
        newPassword: passwordForm.newPassword,
      });
      setPasswordForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      toast.success('Password changed. Other sessions were signed out.');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not change password');
    } finally {
      setSavingPassword(false);
    }
  };

  const displayName = [user?.firstName, user?.lastName].filter(Boolean).join(' ') || user?.username || 'User';

  return (
    <Box>
      <Paper sx={{ p: 3, mb: 3 }}>
        <Grid container spacing={2} alignItems="center">
          <Grid item>
            <Avatar sx={{ width: 64, height: 64, bgcolor: 'primary.main', fontSize: 28 }}>
              {displayName[0]?.toUpperCase()}
            </Avatar>
          </Grid>
          <Grid item xs>
            <Typography variant="h4">{displayName}</Typography>
            <Typography variant="body2" color="text.secondary">
              @{user?.username}
            </Typography>
          </Grid>
          <Grid item>
            <Button variant="outlined" startIcon={<ArrowBack />} onClick={() => navigate('/dashboard')}>
              Back to Dashboard
            </Button>
          </Grid>
        </Grid>
      </Paper>

      {error && (
        <Alert
          severity="error"
          sx={{ mb: 3 }}
          action={
            <Button color="inherit" size="small" startIcon={<Refresh />} onClick={loadProfile}>
              Retry
            </Button>
          }
        >
          {error}
        </Alert>
      )}

      <Grid container spacing={3}>
        <Grid item xs={12} md={4}>
          <Card sx={{ mb: 3 }}>
            <CardContent>
              <Typography variant="h6" gutterBottom>Account</Typography>
              <List dense>
                <ListItem disableGutters>
                  <Person sx={{ mr: 1.5, color: 'text.secondary' }} />
                  <ListItemText primary={user?.username} secondary="Username" />
                </ListItem>
                <ListItem disableGutters>
                  <Email sx={{ mr: 1.5, color: 'text.secondary' }} />
                  <ListItemText primary={user?.email} secondary="Email" />
                </ListItem>
                <ListItem disableGutters>
                  <Security sx={{ mr: 1.5, color: 'text.secondary' }} />
                  <ListItemText
                    primary={<Chip label={user?.role || 'student'} size="small" variant="outlined" />}
                    secondary="Role"
                  />
                </ListItem>
                <ListItem disableGutters>
                  <CheckCircle sx={{ mr: 1.5, color: 'success.main' }} />
                  <ListItemText
                    primary={user?.isActive ? 'Active' : 'Inactive'}
                    secondary="Account status"
                  />
                </ListItem>
              </List>
              {user?.lastLogin && (
                <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 1 }}>
                  Last login {formatDistanceToNow(new Date(user.lastLogin), { addSuffix: true })}
                </Typography>
              )}
              <Divider sx={{ my: 2 }} />
              <Typography variant="caption" color="text.secondary">
                Sessions use httpOnly cookies. Changing your password signs out your other sessions.
              </Typography>
            </CardContent>
          </Card>

          <Card sx={{ mb: 3 }}>
            <CardContent>
              <Typography variant="h6" gutterBottom>Edit Profile</Typography>
              <Box component="form" onSubmit={handleProfileSave}>
                <TextField
                  fullWidth
                  size="small"
                  label="First name"
                  margin="normal"
                  value={profileForm.firstName}
                  onChange={(event) => setProfileForm((prev) => ({ ...prev, firstName: event.target.value }))}
                />
                <TextField
                  fullWidth
                  size="small"
                  label="Last name"
                  margin="normal"
                  value={profileForm.lastName}
                  onChange={(event) => setProfileForm((prev) => ({ ...prev, lastName: event.target.value }))}
                />
                <Button
                  type="submit"
                  variant="contained"
                  startIcon={<Save />}
                  disabled={savingProfile}
                  sx={{ mt: 2 }}
                >
                  {savingProfile ? 'Saving...' : 'Save Profile'}
                </Button>
              </Box>
            </CardContent>
          </Card>

          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>Change Password</Typography>
              <Box component="form" onSubmit={handlePasswordChange}>
                <TextField
                  fullWidth
                  size="small"
                  type="password"
                  label="Current password"
                  margin="normal"
                  autoComplete="current-password"
                  value={passwordForm.currentPassword}
                  onChange={(event) => setPasswordForm((prev) => ({ ...prev, currentPassword: event.target.value }))}
                  required
                />
                <TextField
                  fullWidth
                  size="small"
                  type="password"
                  label="New password"
                  margin="normal"
                  autoComplete="new-password"
                  value={passwordForm.newPassword}
                  onChange={(event) => setPasswordForm((prev) => ({ ...prev, newPassword: event.target.value }))}
                  required
                  helperText="At least 10 characters with upper, lower case and a number"
                />
                <TextField
                  fullWidth
                  size="small"
                  type="password"
                  label="Confirm new password"
                  margin="normal"
                  autoComplete="new-password"
                  value={passwordForm.confirmPassword}
                  onChange={(event) => setPasswordForm((prev) => ({ ...prev, confirmPassword: event.target.value }))}
                  required
                />
                <Button
                  type="submit"
                  variant="outlined"
                  startIcon={<Security />}
                  disabled={savingPassword}
                  sx={{ mt: 2 }}
                >
                  {savingPassword ? 'Changing...' : 'Change Password'}
                </Button>
              </Box>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} md={8}>
          <Card sx={{ mb: 3 }}>
            <CardContent>
              <Typography variant="h6" gutterBottom>Training Stats</Typography>
              {loading ? (
                <LinearProgress />
              ) : (
                <Grid container spacing={2}>
                  <Grid item xs={6} sm={3}>
                    <TrendingUp color="primary" sx={{ fontSize: 28 }} />
                    <Typography variant="h6">{stats?.totalScore ?? 0}</Typography>
                    <Typography variant="caption" color="text.secondary">Total Score</Typography>
                  </Grid>
                  <Grid item xs={6} sm={3}>
                    <EmojiEvents color="warning" sx={{ fontSize: 28 }} />
                    <Typography variant="h6">{stats?.bestScore ?? 0}</Typography>
                    <Typography variant="caption" color="text.secondary">Best Score</Typography>
                  </Grid>
                  <Grid item xs={6} sm={3}>
                    <CheckCircle color="success" sx={{ fontSize: 28 }} />
                    <Typography variant="h6">{stats?.scenariosCompleted ?? 0}</Typography>
                    <Typography variant="caption" color="text.secondary">Scenarios Completed</Typography>
                  </Grid>
                  <Grid item xs={6} sm={3}>
                    <Timer color="info" sx={{ fontSize: 28 }} />
                    <Typography variant="h6">{formatTime(stats?.totalTime)}</Typography>
                    <Typography variant="caption" color="text.secondary">Total Time</Typography>
                  </Grid>
                </Grid>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>Completed Drills</Typography>
              {loading ? (
                <LinearProgress />
              ) : attempts.length === 0 ? (
                <Typography variant="body2" color="text.secondary">
                  You have not completed any drills yet.
                </Typography>
              ) : (
                <List dense>
                  {attempts.map((attempt) => (
                    <ListItem
                      key={attempt.id}
                      disableGutters
                      secondaryAction={
                        <Button size="small" onClick={() => navigate(`/incident/${attempt.id}`)}>
                          Review
                        </Button>
                      }
                    >
                      <ListItemText
                        primary={(attempt.scenarioId || '').replace(/_/g, ' ')}
                        secondary={
                          <>
                            Score {attempt.score}/{attempt.maxScore} · {formatTime(attempt.timeTaken)} ·{' '}
                            {attempt.hintsUsed} hint{attempt.hintsUsed === 1 ? '' : 's'} used
                            {attempt.speedBonus > 0 ? ` · +${attempt.speedBonus} speed bonus` : ''}
                            {attempt.endTime
                              ? ` · ${formatDistanceToNow(new Date(attempt.endTime), { addSuffix: true })}`
                              : ''}
                          </>
                        }
                      />
                    </ListItem>
                  ))}
                </List>
              )}
            </CardContent>
          </Card>
        </Grid>
      </Grid>
    </Box>
  );
};

export default Profile;
