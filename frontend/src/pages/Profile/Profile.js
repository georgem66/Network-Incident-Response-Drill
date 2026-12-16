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
  Typography,
} from '@mui/material';
import {
  ArrowBack,
  CheckCircle,
  Email,
  EmojiEvents,
  Person,
  Refresh,
  Security,
  Timer,
  TrendingUp,
} from '@mui/icons-material';
import { formatDistanceToNow } from 'date-fns';
import { useAuth } from '../../contexts/AuthContext';
import { scoresService } from '../../services/api';

const formatTime = (totalSeconds) => {
  const safe = Math.max(0, Number(totalSeconds) || 0);
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
};

const Profile = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [stats, setStats] = useState(null);
  const [attempts, setAttempts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await scoresService.getUserScores();
      setStats(response.data.data.stats || {});
      setAttempts(response.data.data.attempts || []);
    } catch (err) {
      console.error('Error loading profile:', err);
      setError(err.response?.data?.message || 'Failed to load your progress');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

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
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                Account
              </Typography>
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
                Profile editing and password changes are not available in this build.
              </Typography>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} md={8}>
          <Card sx={{ mb: 3 }}>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                Training Stats
              </Typography>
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
              <Typography variant="h6" gutterBottom>
                Completed Drills
              </Typography>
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
