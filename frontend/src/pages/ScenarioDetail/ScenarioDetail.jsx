import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Typography, Paper, Box, Button, Grid, Card, CardContent,
  Chip, Alert, Stepper, Step, StepLabel, StepContent,
  List, ListItem, ListItemText, ListItemIcon,
  LinearProgress, Dialog, DialogTitle, DialogContent, DialogActions
} from '@mui/material';
import {
  PlayArrow, Security, Warning, CheckCircle,
  Info, Assignment, Timeline, School, Schedule, Refresh
} from '@mui/icons-material';
import toast from 'react-hot-toast';
import { scenarioService, incidentService } from '../../services/api';

const STEP_ORDER = ['identification', 'containment', 'eradication', 'recovery', 'lessons_learned'];
const STEP_LABELS = {
  identification: 'Identification',
  containment: 'Containment',
  eradication: 'Eradication',
  recovery: 'Recovery',
  lessons_learned: 'Lessons Learned',
};

const STEP_ICONS = {
  identification: <Security />,
  containment: <Assignment />,
  eradication: <Warning />,
  recovery: <Timeline />,
  lessons_learned: <CheckCircle />,
};

const getResponseSteps = (scenario) => {
  const steps = scenario?.responseSteps || {};
  return STEP_ORDER
    .map((key) => {
      const value = steps[key];
      if (!value) return null;
      return {
        key,
        title: STEP_LABELS[key],
        objective: value.objective || '',
        actionCount: (value.actions || []).length,
        hintCount: value.hintCount || 0,
      };
    })
    .filter(Boolean);
};

const ScenarioDetail = () => {
  const { scenarioId } = useParams();
  const navigate = useNavigate();
  const [scenario, setScenario] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [startDialogOpen, setStartDialogOpen] = useState(false);
  const [starting, setStarting] = useState(false);

  useEffect(() => {
    const fetchScenario = async () => {
      setLoading(true);
      setError(null);
      try {
        const response = await scenarioService.getById(scenarioId);
        setScenario(response.data.data.scenario);
      } catch (err) {
        console.error('Error fetching scenario:', err);
        setError(err.response?.data?.message || 'Failed to load scenario details');
        toast.error('Failed to load scenario details');
      } finally {
        setLoading(false);
      }
    };
    if (scenarioId) {
      fetchScenario();
    }
  }, [scenarioId]);

  const handleStartIncident = async () => {
    setStarting(true);
    try {
      const response = await incidentService.start(scenarioId);
      // Backend envelope: { success, message, data: { attempt } }
      const { attempt } = response.data.data;
      const { message } = response.data;
      toast.success(message === 'Active attempt already exists' ? 'Resuming your active attempt' : 'Incident started successfully!');
      navigate(`/incident/${attempt.id}`);
    } catch (err) {
      console.error('Error starting incident:', err);
      toast.error(err.response?.data?.message || 'Failed to start incident');
    } finally {
      setStarting(false);
      setStartDialogOpen(false);
    }
  };

  if (loading) {
    return (
      <Box>
        <LinearProgress />
        <Typography variant="h6" sx={{ mt: 2, textAlign: 'center' }}>
          Loading scenario details...
        </Typography>
      </Box>
    );
  }

  if (error || !scenario) {
    return (
      <Box>
        <Alert
          severity="error"
          action={
            <Button color="inherit" size="small" startIcon={<Refresh />} onClick={() => window.location.reload()}>
              Retry
            </Button>
          }
        >
          {error || 'Scenario not found. Please check the URL and try again.'}
        </Alert>
      </Box>
    );
  }

  const attackVector = scenario.attackVector || {};
  const responseSteps = getResponseSteps(scenario);

  return (
    <Box>
      <Paper sx={{ p: 3, mb: 3 }}>
        <Grid container spacing={2} alignItems="center">
          <Grid item xs={12} md={8}>
            <Typography variant="h4" gutterBottom>
              {scenario.title}
            </Typography>
            <Typography variant="body1" color="text.secondary" paragraph>
              {scenario.description}
            </Typography>
            <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', mb: 2 }}>
              <Chip
                label={`Severity: ${scenario.severity}`}
                color={scenario.severity === 'high' || scenario.severity === 'critical' ? 'error' : scenario.severity === 'medium' ? 'warning' : 'info'}
                variant="outlined"
              />
              {scenario.difficultyLevel && (
                <Chip label={`Difficulty: ${scenario.difficultyLevel}`} color="primary" variant="outlined" />
              )}
              {scenario.estimatedCompletionTime && (
                <Chip
                  icon={<Schedule />}
                  label={`Est. time: ${scenario.estimatedCompletionTime} min`}
                  variant="outlined"
                />
              )}
              {scenario.category && (
                <Chip label={scenario.category.replace(/_/g, ' ')} variant="outlined" />
              )}
            </Box>
          </Grid>
          <Grid item xs={12} md={4}>
            <Box sx={{ textAlign: 'center' }}>
              <Button
                variant="contained"
                size="large"
                startIcon={<PlayArrow />}
                onClick={() => setStartDialogOpen(true)}
                disabled={starting}
                sx={{ mb: 2, width: '100%' }}
              >
                {starting ? 'Starting...' : 'Start Incident Response'}
              </Button>
              <Typography variant="caption" display="block" color="text.secondary">
                Starts a new drill or resumes your active attempt for this scenario
              </Typography>
            </Box>
          </Grid>
        </Grid>
      </Paper>

      <Grid container spacing={3}>
        <Grid item xs={12} md={6}>
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                <School sx={{ mr: 1, verticalAlign: 'middle' }} />
                Learning Objectives
              </Typography>
              {scenario.learningObjectives?.length ? (
                <List dense>
                  {scenario.learningObjectives.map((objective, index) => (
                    <ListItem key={index}>
                      <ListItemIcon>
                        <CheckCircle color="primary" fontSize="small" />
                      </ListItemIcon>
                      <ListItemText primary={objective} />
                    </ListItem>
                  ))}
                </List>
              ) : (
                <Typography variant="body2" color="text.secondary">
                  No learning objectives are recorded for this scenario.
                </Typography>
              )}
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} md={6}>
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                <Warning sx={{ mr: 1, verticalAlign: 'middle' }} />
                Evidence and Debrief
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
                During the drill you get an Evidence Locker with collected alerts, logs, packet captures and endpoint detections.
              </Typography>
              <List dense>
                {attackVector.type && (
                  <>
                    <ListItem>
                      <ListItemText primary="Attack type" secondary={attackVector.type} />
                    </ListItem>
                    <ListItem>
                      <ListItemText primary="Target" secondary={attackVector.target || '—'} />
                    </ListItem>
                    <ListItem>
                      <ListItemText primary="Method" secondary={attackVector.method || '—'} />
                    </ListItem>
                  </>
                )}
                <ListItem>
                  <ListItemText
                    primary="Evidence artifacts"
                    secondary={`${scenario.evidence?.length || 0} artifacts available inside the drill`}
                  />
                </ListItem>
                <ListItem>
                  <ListItemText
                    primary="Indicators of compromise"
                    secondary="Revealed in the debrief after you complete the drill"
                  />
                </ListItem>
                <ListItem>
                  <ListItemText
                    primary="Scoring"
                    secondary={`${scenario.scoringCriteria?.stepPoints ?? 16} points per phase, ${scenario.scoringCriteria?.penaltyPerHint ?? 2} points per hint, up to +${scenario.scoringCriteria?.speedBonus ?? 0} speed bonus`}
                  />
                </ListItem>
                <ListItem>
                  <ListItemText
                    primary="Grading"
                    secondary="Answers are graded on the server. Each phase gives points for correct actions and deducts for wrong picks."
                  />
                </ListItem>
              </List>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12}>
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                <Timeline sx={{ mr: 1, verticalAlign: 'middle' }} />
                Incident Response Steps
              </Typography>
              {responseSteps.length === 0 ? (
                <Typography variant="body2" color="text.secondary">
                  No response steps are recorded for this scenario.
                </Typography>
              ) : (
                <Stepper activeStep={-1} orientation="vertical">
                  {responseSteps.map((step, index) => (
                    <Step key={step.key}>
                      <StepLabel icon={STEP_ICONS[step.key] || <Info />}>
                        <Typography variant="subtitle1">
                          {index + 1}. {step.title}
                        </Typography>
                      </StepLabel>
                      <StepContent>
                        <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                          {step.objective}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          {step.actionCount} decision options · {step.hintCount} hints available during the drill
                        </Typography>
                      </StepContent>
                    </Step>
                  ))}
                </Stepper>
              )}
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      <Dialog
        open={startDialogOpen}
        onClose={() => setStartDialogOpen(false)}
        maxWidth="sm"
        fullWidth
      >
        <DialogTitle>
          Start Incident Response Drill
        </DialogTitle>
        <DialogContent>
          <Alert severity="info" sx={{ mb: 2 }}>
            You are about to start the incident response drill for "{scenario.title}".
            This will begin timing your response and track your progress.
          </Alert>
          <Typography variant="body2" paragraph>
            During this drill you will:
          </Typography>
          <List dense>
            <ListItem>
              <ListItemIcon><CheckCircle color="primary" fontSize="small" /></ListItemIcon>
              <ListItemText primary="Inspect alerts, logs, packet captures and endpoint detections in the Evidence Locker" />
            </ListItem>
            <ListItem>
              <ListItemIcon><CheckCircle color="primary" fontSize="small" /></ListItemIcon>
              <ListItemText primary="Select the response actions that apply to each phase; the server grades your answers" />
            </ListItem>
            <ListItem>
              <ListItemIcon><CheckCircle color="primary" fontSize="small" /></ListItemIcon>
              <ListItemText primary="Use hints if you get stuck (each hint costs points) and finish in time for a speed bonus" />
            </ListItem>
          </List>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setStartDialogOpen(false)} disabled={starting}>
            Cancel
          </Button>
          <Button
            onClick={handleStartIncident}
            variant="contained"
            startIcon={<PlayArrow />}
            disabled={starting}
          >
            {starting ? 'Starting...' : 'Begin Drill'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default ScenarioDetail;
