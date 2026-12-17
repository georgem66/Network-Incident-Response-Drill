import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  CircularProgress,
  Paper,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material';
import { Refresh } from '@mui/icons-material';
import toast from 'react-hot-toast';
import { useAuth } from '../../contexts/AuthContext';
import { scenarioService, scoresService } from '../../services/api';

const formatTime = (totalSeconds) => {
  if (totalSeconds === null || totalSeconds === undefined) return '—';
  const safe = Math.max(0, Number(totalSeconds) || 0);
  return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, '0')}`;
};

const formatDate = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString();
};

const statusColor = (status) => {
  if (status === 'completed') return 'success';
  if (status === 'active') return 'primary';
  return 'default';
};

const Instructor = () => {
  const { user } = useAuth();
  const allowed = Boolean(user && ['instructor', 'admin'].includes(user.role));
  const [attempts, setAttempts] = useState([]);
  const [scenarios, setScenarios] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [busyScenario, setBusyScenario] = useState(null);

  const load = useCallback(async () => {
    if (!allowed) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [attemptsRes, scenariosRes] = await Promise.all([
        scoresService.getAllAttempts({ limit: 100 }),
        scenarioService.getAll({ includeUnpublished: true }),
      ]);
      setAttempts(attemptsRes.data.data.attempts || []);
      setScenarios(scenariosRes.data.data.scenarios || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load instructor data');
    } finally {
      setLoading(false);
    }
  }, [allowed]);

  useEffect(() => {
    load();
  }, [load]);

  const scenarioTitles = scenarios.reduce((acc, scenario) => {
    acc[scenario._id] = scenario.title;
    return acc;
  }, {});

  const togglePublish = async (scenario, checked) => {
    setBusyScenario(scenario._id);
    try {
      await scenarioService.setPublished(scenario._id, checked);
      toast.success(checked ? 'Scenario published' : 'Scenario unpublished');
      await load();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not update publication state');
    } finally {
      setBusyScenario(null);
    }
  };

  if (!allowed) {
    return (
      <Alert severity="warning">
        This page is available to instructor and admin accounts only.
      </Alert>
    );
  }

  return (
    <Box>
      <Paper sx={{ p: 3, mb: 3 }}>
        <Typography variant="h4" gutterBottom>Instructor Console</Typography>
        <Typography variant="body1" color="text.secondary">
          Review every learner attempt and control which scenarios are published. Full scenario authoring is
          available through the API (Swagger at /api-docs) with instructor or admin credentials.
        </Typography>
      </Paper>

      {error && (
        <Alert
          severity="error"
          sx={{ mb: 3 }}
          action={<Button color="inherit" size="small" startIcon={<Refresh />} onClick={load}>Retry</Button>}
        >
          {error}
        </Alert>
      )}

      <Card sx={{ mb: 3 }}>
        <CardContent>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
            <Typography variant="h6">Scenarios</Typography>
            <Button variant="outlined" size="small" startIcon={<Refresh />} onClick={load} disabled={loading}>
              Refresh
            </Button>
          </Box>
          {loading ? (
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, py: 2 }}>
              <CircularProgress size={20} />
              <Typography variant="body2" color="text.secondary">Loading...</Typography>
            </Box>
          ) : (
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Scenario</TableCell>
                    <TableCell>Severity</TableCell>
                    <TableCell>Difficulty</TableCell>
                    <TableCell>Est. time</TableCell>
                    <TableCell align="right">Published</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {scenarios.map((scenario) => (
                    <TableRow key={scenario._id}>
                      <TableCell>
                        <Typography variant="body2">{scenario.title}</Typography>
                        <Typography variant="caption" color="text.secondary">{scenario._id}</Typography>
                      </TableCell>
                      <TableCell><Chip label={scenario.severity} size="small" variant="outlined" /></TableCell>
                      <TableCell>{scenario.difficultyLevel}</TableCell>
                      <TableCell>{scenario.estimatedCompletionTime} min</TableCell>
                      <TableCell align="right">
                        <Switch
                          checked={scenario.isPublished !== false}
                          onChange={(event) => togglePublish(scenario, event.target.checked)}
                          disabled={busyScenario === scenario._id}
                          inputProps={{ 'aria-label': `Toggle publication for ${scenario.title}` }}
                        />
                      </TableCell>
                    </TableRow>
                  ))}
                  {scenarios.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={5}>
                        <Typography variant="body2" color="text.secondary">No scenarios found.</Typography>
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardContent>
          <Typography variant="h6" gutterBottom>All Attempts ({attempts.length})</Typography>
          {loading ? (
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, py: 2 }}>
              <CircularProgress size={20} />
              <Typography variant="body2" color="text.secondary">Loading...</Typography>
            </Box>
          ) : (
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Learner</TableCell>
                    <TableCell>Scenario</TableCell>
                    <TableCell>Status</TableCell>
                    <TableCell align="right">Score</TableCell>
                    <TableCell align="right">Time</TableCell>
                    <TableCell align="right">Hints</TableCell>
                    <TableCell align="right">Speed bonus</TableCell>
                    <TableCell>Started</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {attempts.map((attempt) => (
                    <TableRow key={attempt.id}>
                      <TableCell>
                        {attempt.user?.firstName
                          ? `${attempt.user.firstName} ${attempt.user.lastName || ''}`.trim()
                          : attempt.user?.username || 'Unknown'}
                      </TableCell>
                      <TableCell>{scenarioTitles[attempt.scenarioId] || attempt.scenarioId}</TableCell>
                      <TableCell><Chip label={attempt.status} size="small" color={statusColor(attempt.status)} /></TableCell>
                      <TableCell align="right">{attempt.score}/{attempt.maxScore}</TableCell>
                      <TableCell align="right">{formatTime(attempt.timeTaken)}</TableCell>
                      <TableCell align="right">{attempt.hintsUsed}</TableCell>
                      <TableCell align="right">{attempt.speedBonus > 0 ? `+${attempt.speedBonus}` : '—'}</TableCell>
                      <TableCell>{formatDate(attempt.startTime)}</TableCell>
                    </TableRow>
                  ))}
                  {attempts.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={8}>
                        <Typography variant="body2" color="text.secondary">No attempts recorded yet.</Typography>
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </CardContent>
      </Card>
    </Box>
  );
};

export default Instructor;
