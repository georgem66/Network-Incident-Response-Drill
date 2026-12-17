import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
  Avatar,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  CircularProgress,
  FormControl,
  Grid,
  InputLabel,
  MenuItem,
  Paper,
  Select,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material';
import {
  CheckCircle,
  EmojiEvents,
  Refresh,
  Speed,
  Timer,
  TrendingUp,
} from '@mui/icons-material';
import { formatDistanceToNow } from 'date-fns';
import { scenarioService, scoresService } from '../../services/api';
import { getSocket } from '../../services/socket';

const formatTime = (totalSeconds) => {
  const safe = Math.max(0, Number(totalSeconds) || 0);
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
};

const getRankIcon = (rank) => {
  if (rank === 1) return <EmojiEvents sx={{ color: 'gold' }} />;
  if (rank === 2) return <EmojiEvents sx={{ color: 'silver' }} />;
  if (rank === 3) return <EmojiEvents sx={{ color: '#CD7F32' }} />;
  return rank;
};

const Leaderboard = () => {
  const [leaderboard, setLeaderboard] = useState([]);
  const [userStats, setUserStats] = useState(null);
  const [scenarioTitles, setScenarioTitles] = useState({});
  const [scenarioFilter, setScenarioFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [liveConnected, setLiveConnected] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = { limit: 20 };
      if (scenarioFilter !== 'all') params.scenario = scenarioFilter;
      const [leaderboardRes, scoresRes, scenariosRes] = await Promise.all([
        scoresService.getLeaderboard(params),
        scoresService.getUserScores(),
        scenarioService.getAll(),
      ]);
      setLeaderboard(leaderboardRes.data.data.leaderboard || []);
      setUserStats(scoresRes.data.data.stats || null);
      const scenarios = scenariosRes.data.data.scenarios || [];
      setScenarioTitles(
        scenarios.reduce((acc, scenario) => {
          acc[scenario._id] = scenario.title;
          return acc;
        }, {})
      );
    } catch (err) {
      console.error('Error loading leaderboard:', err);
      setError(err.response?.data?.message || 'Failed to load leaderboard data');
    } finally {
      setLoading(false);
    }
  }, [scenarioFilter]);

  const loadRef = useRef(loadData);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    loadRef.current = loadData;
  }, [loadData]);

  useEffect(() => {
    const socket = getSocket();
    const handleConnect = () => {
      setLiveConnected(true);
      socket.emit('leaderboard:join');
    };
    const handleDisconnect = () => setLiveConnected(false);
    const handleUpdate = () => loadRef.current();
    socket.on('connect', handleConnect);
    socket.on('disconnect', handleDisconnect);
    socket.on('leaderboard:updated', handleUpdate);
    if (!socket.connected) {
      socket.connect();
    } else {
      handleConnect();
    }
    return () => {
      socket.emit('leaderboard:leave');
      socket.off('connect', handleConnect);
      socket.off('disconnect', handleDisconnect);
      socket.off('leaderboard:updated', handleUpdate);
    };
  }, []);

  return (
    <Box>
      <Paper sx={{ p: 3, mb: 3 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap', mb: 1 }}>
          <Typography variant="h4">
            <EmojiEvents sx={{ mr: 1, verticalAlign: 'middle' }} />
            Leaderboard
          </Typography>
          <Chip
            label={liveConnected ? 'Live updates on' : 'Live updates offline'}
            color={liveConnected ? 'success' : 'default'}
            size="small"
            variant="outlined"
          />
        </Box>
        <Typography variant="body1" color="text.secondary">
          Top completed drills across all users, ranked by score (fastest completion breaks ties). New completions appear automatically.
        </Typography>
      </Paper>

      {error && (
        <Alert
          severity="error"
          sx={{ mb: 3 }}
          action={
            <Button color="inherit" size="small" startIcon={<Refresh />} onClick={loadData}>
              Retry
            </Button>
          }
        >
          {error}
        </Alert>
      )}

      <Grid container spacing={3}>
        <Grid item xs={12}>
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                Your Progress
              </Typography>
              <Grid container spacing={2}>
                <Grid item xs={6} md={3}>
                  <Box sx={{ textAlign: 'center', p: 1 }}>
                    <TrendingUp color="primary" sx={{ fontSize: 30, mb: 1 }} />
                    <Typography variant="h6">{userStats?.totalScore ?? 0}</Typography>
                    <Typography variant="caption" color="text.secondary">
                      Total Score
                    </Typography>
                  </Box>
                </Grid>
                <Grid item xs={6} md={3}>
                  <Box sx={{ textAlign: 'center', p: 1 }}>
                    <CheckCircle color="success" sx={{ fontSize: 30, mb: 1 }} />
                    <Typography variant="h6">{userStats?.scenariosCompleted ?? 0}</Typography>
                    <Typography variant="caption" color="text.secondary">
                      Scenarios Completed
                    </Typography>
                  </Box>
                </Grid>
                <Grid item xs={6} md={3}>
                  <Box sx={{ textAlign: 'center', p: 1 }}>
                    <Speed color="info" sx={{ fontSize: 30, mb: 1 }} />
                    <Typography variant="h6">{userStats?.averageScore ?? 0}</Typography>
                    <Typography variant="caption" color="text.secondary">
                      Avg Score
                    </Typography>
                  </Box>
                </Grid>
                <Grid item xs={6} md={3}>
                  <Box sx={{ textAlign: 'center', p: 1 }}>
                    <Timer color="warning" sx={{ fontSize: 30, mb: 1 }} />
                    <Typography variant="h6">{formatTime(userStats?.totalTime)}</Typography>
                    <Typography variant="caption" color="text.secondary">
                      Total Time
                    </Typography>
                  </Box>
                </Grid>
              </Grid>
              {userStats?.bestScore !== undefined && (
                <Box sx={{ mt: 1 }}>
                  <Typography variant="body2" color="text.secondary">
                    Best score: {userStats.bestScore} · Completed attempts: {userStats.totalAttempts ?? 0}
                  </Typography>
                </Box>
              )}
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12}>
          <Card>
            <CardContent>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 2, mb: 2, flexWrap: 'wrap' }}>
                <Typography variant="h6">Top Performers</Typography>
                <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
                  <FormControl size="small" sx={{ minWidth: 200 }}>
                    <InputLabel id="leaderboard-scenario-label">Scenario</InputLabel>
                    <Select
                      labelId="leaderboard-scenario-label"
                      value={scenarioFilter}
                      label="Scenario"
                      onChange={(event) => setScenarioFilter(event.target.value)}
                    >
                      <MenuItem value="all">All scenarios</MenuItem>
                      {Object.entries(scenarioTitles).map(([id, title]) => (
                        <MenuItem key={id} value={id}>{title}</MenuItem>
                      ))}
                    </Select>
                  </FormControl>
                  <Button variant="outlined" startIcon={<Refresh />} onClick={loadData} disabled={loading}>
                    Refresh
                  </Button>
                </Box>
              </Box>

              {loading ? (
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, py: 3 }}>
                  <CircularProgress size={20} />
                  <Typography variant="body2" color="text.secondary">Loading leaderboard...</Typography>
                </Box>
              ) : (
                <TableContainer>
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell>Rank</TableCell>
                        <TableCell>User</TableCell>
                        <TableCell>Scenario</TableCell>
                        <TableCell align="right">Score</TableCell>
                        <TableCell align="right">Time</TableCell>
                        <TableCell align="right">Hints</TableCell>
                        <TableCell>Completed</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {leaderboard.map((entry) => (
                        <TableRow key={`${entry.rank}-${entry.user?.username || 'unknown'}-${entry.scenarioId}-${entry.completedAt || ''}`}>
                          <TableCell>
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                              {getRankIcon(entry.rank)}
                              <Typography variant="body2">{entry.rank}</Typography>
                            </Box>
                          </TableCell>
                          <TableCell>
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                              <Avatar sx={{ width: 28, height: 28, bgcolor: 'primary.main', fontSize: 14 }}>
                                {(entry.user?.username || '?')[0].toUpperCase()}
                              </Avatar>
                              <Typography variant="body2">
                                {entry.user?.firstName
                                  ? `${entry.user.firstName} ${entry.user.lastName || ''}`.trim()
                                  : entry.user?.username || 'Unknown user'}
                              </Typography>
                            </Box>
                          </TableCell>
                          <TableCell>{scenarioTitles[entry.scenarioId] || entry.scenarioId}</TableCell>
                          <TableCell align="right">{entry.score}</TableCell>
                          <TableCell align="right">{formatTime(entry.timeTaken)}</TableCell>
                          <TableCell align="right">{entry.hintsUsed}</TableCell>
                          <TableCell>
                            {entry.completedAt ? (
                              <Typography variant="body2" color="text.secondary">
                                {formatDistanceToNow(new Date(entry.completedAt), { addSuffix: true })}
                              </Typography>
                            ) : '—'}
                          </TableCell>
                        </TableRow>
                      ))}
                      {leaderboard.length === 0 && (
                        <TableRow>
                          <TableCell colSpan={7}>
                            <Typography variant="body2" color="text.secondary" sx={{ py: 2, textAlign: 'center' }}>
                              No completed drills yet. Complete a scenario to appear on the leaderboard.
                            </Typography>
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </TableContainer>
              )}
            </CardContent>
          </Card>
        </Grid>
      </Grid>
    </Box>
  );
};

export default Leaderboard;
