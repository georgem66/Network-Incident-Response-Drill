import React, { useState, useEffect, useCallback } from 'react';
import {
  Box,
  Grid,
  Card,
  CardContent,
  Typography,
  Button,
  Chip,
  LinearProgress,
  Alert,
  Paper,
  List,
  ListItem,
  ListItemIcon,
  ListItemText,
  Avatar,
  Divider,
} from '@mui/material';
import {
  Security,
  Assignment,
  EmojiEvents,
  Warning,
  CheckCircle,
  Error as ErrorIcon,
  PlayArrow,
  TrendingUp,
  Timeline,
  Refresh,
} from '@mui/icons-material';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { formatDistanceToNow } from 'date-fns';
import { useAuth } from '../../contexts/AuthContext';
import { scenarioService, incidentService, scoresService, toolsService } from '../../services/api';

const Dashboard = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [scenarios, setScenarios] = useState([]);
  const [startingId, setStartingId] = useState(null);
  const [recentAttempts, setRecentAttempts] = useState([]);
  const [userStats, setUserStats] = useState({});
  const [alerts, setAlerts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchDashboardData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [scenariosRes, attemptsRes, statsRes, alertsRes] = await Promise.all([
        scenarioService.getAll(),
        incidentService.getAll({ status: 'active' }),
        scoresService.getUserScores(),
        toolsService.getSuricataAlerts(),
      ]);
      setScenarios(scenariosRes.data.data.scenarios || []);
      setRecentAttempts((attemptsRes.data.data.attempts || []).slice(0, 5));
      setUserStats(statsRes.data.data.stats || {});
      setAlerts((alertsRes.data.data.alerts || []).slice(0, 4));
    } catch (err) {
      console.error('Failed to fetch dashboard data:', err);
      setError(err.response?.data?.message || 'Failed to load dashboard data. Is the backend running?');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDashboardData();
  }, [fetchDashboardData]);

  const handleStartScenario = async (scenarioId) => {
    if (startingId) return;
    setStartingId(scenarioId);
    try {
      const response = await incidentService.start(scenarioId);
      const { attempt } = response.data.data;
      navigate(`/incident/${attempt.id}`);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to start drill');
    } finally {
      setStartingId(null);
    }
  };

  const getSeverityColor = (severity) => {
    switch (severity) {
      case 'critical':
      case 'high':
        return 'error';
      case 'medium':
        return 'warning';
      case 'low':
        return 'info';
      default:
        return 'default';
    }
  };

  const getStatusColor = (status) => {
    switch (status) {
      case 'completed':
        return 'success';
      case 'active':
        return 'primary';
      case 'paused':
        return 'warning';
      default:
        return 'default';
    }
  };

  const alertIcon = (severity) => {
    switch (severity) {
      case 'high':
      case 'critical':
        return <ErrorIcon color="error" />;
      case 'medium':
        return <Warning color="warning" />;
      default:
        return <CheckCircle color="info" />;
    }
  };

  if (loading && !error) {
    return (
      <Box>
        <LinearProgress />
        <Box sx={{ p: 2 }}>
          <Typography>Loading dashboard...</Typography>
        </Box>
      </Box>
    );
  }

  return (
    <Box>
      <Paper sx={{ p: 3, mb: 3, background: 'linear-gradient(135deg, #1976d2 0%, #42a5f5 100%)' }}>
        <Typography variant="h4" sx={{ color: 'white', fontWeight: 600, mb: 1 }}>
          Welcome back, {user?.firstName || user?.username}!
        </Typography>
        <Typography variant="body1" sx={{ color: 'rgba(255,255,255,0.8)' }}>
          Ready to enhance your incident response skills? Choose a scenario below to get started.
        </Typography>
      </Paper>

      {error && (
        <Alert
          severity="error"
          sx={{ mb: 3 }}
          action={
            <Button color="inherit" size="small" startIcon={<Refresh />} onClick={fetchDashboardData}>
              Retry
            </Button>
          }
        >
          {error}
        </Alert>
      )}

      <Grid container spacing={3}>
        <Grid item xs={12} sm={6} md={3}>
          <Card>
            <CardContent>
              <Box sx={{ display: 'flex', alignItems: 'center', mb: 1 }}>
                <Avatar sx={{ bgcolor: 'primary.main', mr: 2 }}>
                  <Assignment />
                </Avatar>
                <Typography variant="h6">Scenarios</Typography>
              </Box>
              <Typography variant="h4" sx={{ fontWeight: 600 }}>
                {userStats.scenariosCompleted || 0}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                Completed
              </Typography>
            </CardContent>
          </Card>
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          <Card>
            <CardContent>
              <Box sx={{ display: 'flex', alignItems: 'center', mb: 1 }}>
                <Avatar sx={{ bgcolor: 'success.main', mr: 2 }}>
                  <EmojiEvents />
                </Avatar>
                <Typography variant="h6">Best Score</Typography>
              </Box>
              <Typography variant="h4" sx={{ fontWeight: 600 }}>
                {userStats.bestScore || 0}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                Points
              </Typography>
            </CardContent>
          </Card>
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          <Card>
            <CardContent>
              <Box sx={{ display: 'flex', alignItems: 'center', mb: 1 }}>
                <Avatar sx={{ bgcolor: 'info.main', mr: 2 }}>
                  <Timeline />
                </Avatar>
                <Typography variant="h6">Avg Score</Typography>
              </Box>
              <Typography variant="h4" sx={{ fontWeight: 600 }}>
                {userStats.averageScore || 0}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                Points
              </Typography>
            </CardContent>
          </Card>
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          <Card>
            <CardContent>
              <Box sx={{ display: 'flex', alignItems: 'center', mb: 1 }}>
                <Avatar sx={{ bgcolor: 'warning.main', mr: 2 }}>
                  <TrendingUp />
                </Avatar>
                <Typography variant="h6">Total Time</Typography>
              </Box>
              <Typography variant="h4" sx={{ fontWeight: 600 }}>
                {Math.floor((userStats.totalTime || 0) / 60)}m
              </Typography>
              <Typography variant="body2" color="text.secondary">
                Training
              </Typography>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} md={8}>
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom sx={{ display: 'flex', alignItems: 'center' }}>
                <Security sx={{ mr: 1 }} />
                Available Scenarios
              </Typography>
              {scenarios.length === 0 ? (
                <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                  No scenarios are loaded. Make sure MongoDB is running and seeded with mongo-init.js.
                </Typography>
              ) : (
                <Box sx={{ mb: 2 }}>
                  {scenarios.map((scenario) => (
                    <Card key={scenario._id} variant="outlined" sx={{ mb: 2 }}>
                      <CardContent>
                        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', mb: 2 }}>
                          <Box sx={{ flex: 1 }}>
                            <Typography variant="h6" gutterBottom>
                              {scenario.title}
                            </Typography>
                            <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                              {scenario.description}
                            </Typography>
                            <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                              <Chip
                                label={scenario.severity}
                                color={getSeverityColor(scenario.severity)}
                                size="small"
                              />
                              <Chip
                                label={scenario.difficultyLevel}
                                variant="outlined"
                                size="small"
                              />
                              <Chip
                                label={`${scenario.estimatedCompletionTime}min`}
                                variant="outlined"
                                size="small"
                              />
                            </Box>
                          </Box>
                          <Button
                            variant="contained"
                            startIcon={<PlayArrow />}
                            onClick={() => handleStartScenario(scenario._id)}
                            disabled={startingId === scenario._id}
                            sx={{ ml: 2 }}
                          >
                            {startingId === scenario._id ? 'Starting...' : 'Start'}
                          </Button>
                        </Box>
                      </CardContent>
                    </Card>
                  ))}
                </Box>
              )}
              <Button
                variant="outlined"
                fullWidth
                onClick={() => navigate('/scenarios')}
              >
                View All Scenarios
              </Button>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} md={4}>
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom sx={{ display: 'flex', alignItems: 'center' }}>
                <Warning sx={{ mr: 1 }} />
                Recent Suricata Alerts (sample data)
              </Typography>
              {alerts.length === 0 ? (
                <Typography variant="body2" color="text.secondary">
                  No IDS alerts returned by the backend.
                </Typography>
              ) : (
                <List>
                  {alerts.map((alert, index) => (
                    <React.Fragment key={alert.id}>
                      <ListItem sx={{ px: 0 }} alignItems="flex-start">
                        <ListItemIcon>{alertIcon(alert.severity)}</ListItemIcon>
                        <ListItemText
                          primary={
                            <Typography variant="subtitle2" component="span">
                              {alert.signature}
                            </Typography>
                          }
                          secondary={
                            <>
                              <Typography variant="body2" component="span" color="text.secondary">
                                {alert.message}
                              </Typography>
                              <br />
                              <Typography variant="caption" color="text.secondary">
                                {alert.source_ip} → {alert.dest_ip} ·{' '}
                                {formatDistanceToNow(new Date(alert.timestamp), { addSuffix: true })}
                              </Typography>
                            </>
                          }
                        />
                      </ListItem>
                      {index < alerts.length - 1 && <Divider />}
                    </React.Fragment>
                  ))}
                </List>
              )}
            </CardContent>
          </Card>

          <Card sx={{ mt: 2 }}>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                Active Attempts
              </Typography>
              <List>
                {recentAttempts.map((attempt, index) => (
                  <React.Fragment key={attempt.id}>
                    <ListItem sx={{ px: 0 }}>
                      <ListItemText
                        primary={`Scenario: ${(attempt.scenarioId || '').replace(/_/g, ' ')}`}
                        secondary={
                          <>
                            <Chip
                              label={attempt.status}
                              color={getStatusColor(attempt.status)}
                              size="small"
                              sx={{ mr: 1 }}
                            />
                            Score: {attempt.score}/{attempt.maxScore}
                          </>
                        }
                      />
                    </ListItem>
                    {index < recentAttempts.length - 1 && <Divider />}
                  </React.Fragment>
                ))}
                {recentAttempts.length === 0 && (
                  <ListItem sx={{ px: 0 }}>
                    <ListItemText
                      primary="No active attempts"
                      secondary="Start a scenario to see your in-progress drills here"
                    />
                  </ListItem>
                )}
              </List>
            </CardContent>
          </Card>
        </Grid>
      </Grid>
    </Box>
  );
};

export default Dashboard;
