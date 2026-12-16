import React, { useCallback, useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Checkbox,
  Chip,
  Divider,
  FormControlLabel,
  Grid,
  LinearProgress,
  List,
  ListItem,
  ListItemText,
  Paper,
  Step,
  StepContent,
  StepLabel,
  Stepper,
  Typography,
} from '@mui/material';
import {
  ArrowBack,
  CheckCircle,
  EmojiEvents,
  HelpOutline,
  Lightbulb,
  RadioButtonUnchecked,
  Refresh,
  Timer,
} from '@mui/icons-material';
import toast from 'react-hot-toast';
import { incidentService } from '../../services/api';

const STEP_ORDER = ['identification', 'containment', 'eradication', 'recovery', 'lessons_learned'];
const STEP_SCORE = 20;

const STEP_META = {
  identification: { title: 'Identification', icon: <RadioButtonUnchecked /> },
  containment: { title: 'Containment', icon: <RadioButtonUnchecked /> },
  eradication: { title: 'Eradication', icon: <RadioButtonUnchecked /> },
  recovery: { title: 'Recovery', icon: <RadioButtonUnchecked /> },
  lessons_learned: { title: 'Lessons Learned', icon: <CheckCircle /> },
};

const formatTime = (totalSeconds) => {
  const safe = Math.max(0, Number(totalSeconds) || 0);
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
};

const buildSteps = (scenario) => {
  const steps = scenario?.responseSteps || {};
  return STEP_ORDER.map((key) => {
    const value = steps[key === 'lessons_learned' ? 'lessonsLearned' : key] || steps[key] || {};
    return {
      key,
      title: STEP_META[key].title,
      tasks: value.tasks || [],
      hints: value.hints || [],
    };
  });
};

const IncidentResponse = () => {
  const { attemptId } = useParams();
  const navigate = useNavigate();
  const [attempt, setAttempt] = useState(null);
  const [scenario, setScenario] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [taskChecks, setTaskChecks] = useState({});
  const [revealed, setRevealed] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [usingHint, setUsingHint] = useState(false);
  const [elapsed, setElapsed] = useState(0);

  const loadAttempt = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await incidentService.getById(attemptId);
      setAttempt(response.data.data.attempt);
      setScenario(response.data.data.scenario);
    } catch (err) {
      console.error('Error fetching attempt:', err);
      setError(err.response?.data?.message || 'Failed to load incident response data');
    } finally {
      setLoading(false);
    }
  }, [attemptId]);

  useEffect(() => {
    if (attemptId) {
      loadAttempt();
    }
  }, [attemptId, loadAttempt]);

  const isCompleted = attempt?.status === 'completed';

  // Tick the elapsed timer while the drill is active.
  useEffect(() => {
    if (!attempt || isCompleted) return undefined;
    const updateElapsed = () => {
      const startedAt = new Date(attempt.startTime).getTime();
      setElapsed(Number.isNaN(startedAt) ? 0 : Math.floor((Date.now() - startedAt) / 1000));
    };
    updateElapsed();
    const interval = setInterval(updateElapsed, 1000);
    return () => clearInterval(interval);
  }, [attempt, isCompleted]);

  const steps = buildSteps(scenario);
  const currentStepKey = attempt?.currentStep || 'identification';
  const currentIndex = Math.max(0, STEP_ORDER.indexOf(currentStepKey));
  const currentStep = steps[currentIndex];

  const handleTaskToggle = (taskKey, checked) => {
    setTaskChecks((prev) => ({ ...prev, [taskKey]: checked }));
  };

  const handleCompleteStep = async () => {
    if (!currentStep || submitting) return;
    setSubmitting(true);
    try {
      const response = await incidentService.updateStep(attemptId, {
        step: currentStep.key,
        score: STEP_SCORE,
      });
      const updated = response.data.data.attempt;
      setAttempt(updated);
      if (updated.status === 'completed') {
        toast.success(`Incident response completed with ${updated.score} points!`);
      } else {
        toast.success(`${currentStep.title} completed (+${STEP_SCORE} points)`);
      }
    } catch (err) {
      console.error('Error updating progress:', err);
      toast.error(err.response?.data?.message || 'Failed to save progress');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUseHint = async () => {
    if (!currentStep || usingHint || isCompleted) return;
    const stepKey = currentStep.key;
    const revealedCount = revealed[stepKey] || 0;
    const hintText = currentStep.hints[revealedCount];
    if (!hintText) {
      toast('No more hints available for this step');
      return;
    }
    setUsingHint(true);
    try {
      const response = await incidentService.useHint(attemptId);
      const { attempt: updated, penalty } = response.data.data;
      setAttempt(updated);
      setRevealed((prev) => ({ ...prev, [stepKey]: revealedCount + 1 }));
      toast.success(`Hint revealed (-${penalty} points)`);
    } catch (err) {
      console.error('Error getting hint:', err);
      toast.error(err.response?.data?.message || 'Could not retrieve a hint');
    } finally {
      setUsingHint(false);
    }
  };

  if (loading) {
    return (
      <Box>
        <LinearProgress />
        <Typography variant="h6" sx={{ mt: 2, textAlign: 'center' }}>
          Loading incident response interface...
        </Typography>
      </Box>
    );
  }

  if (error || !attempt || !scenario) {
    return (
      <Box>
        <Alert
          severity="error"
          action={
            <Button color="inherit" size="small" startIcon={<Refresh />} onClick={loadAttempt}>
              Retry
            </Button>
          }
        >
          {error || 'Incident attempt not found.'}
        </Alert>
        <Button sx={{ mt: 2 }} startIcon={<ArrowBack />} onClick={() => navigate('/scenarios')}>
          Back to Scenarios
        </Button>
      </Box>
    );
  }

  const activeStepIndex = isCompleted ? steps.length : currentIndex;
  const hintsForCurrentStep = currentStep?.hints || [];
  const revealedForCurrentStep = revealed[currentStep?.key] || 0;
  const canRevealMore = revealedForCurrentStep < hintsForCurrentStep.length;
  const totalTasks = currentStep?.tasks.length || 0;
  const checkedTasks = (currentStep?.tasks || []).filter(
    (task, index) => taskChecks[`${currentStep.key}:${index}`]
  ).length;

  return (
    <Box>
      <Paper sx={{ p: 2, mb: 3 }}>
        <Grid container alignItems="center" spacing={2}>
          <Grid item xs={12} md={7}>
            <Typography variant="h5">
              Incident Response: {scenario.title}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Work through the incident response steps in order. Completing each step adds {STEP_SCORE} points.
            </Typography>
          </Grid>
          <Grid item xs={12} md={5}>
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 1, flexWrap: 'wrap' }}>
              <Chip
                icon={isCompleted ? <CheckCircle /> : <Timer />}
                label={`Time: ${formatTime(isCompleted ? attempt.timeTaken : elapsed)}`}
                color={isCompleted ? 'success' : 'default'}
              />
              <Chip
                icon={<EmojiEvents />}
                label={`Score: ${attempt.score}/${attempt.maxScore}`}
                color="primary"
                variant="outlined"
              />
              <Chip label={`Hints used: ${attempt.hintsUsed}`} variant="outlined" />
            </Box>
          </Grid>
        </Grid>
      </Paper>

      {isCompleted && (
        <Alert severity="success" sx={{ mb: 3 }}>
          This incident response is complete. Final score: {attempt.score}/{attempt.maxScore} in{' '}
          {formatTime(attempt.timeTaken)} with {attempt.hintsUsed} hint{attempt.hintsUsed === 1 ? '' : 's'} used.
        </Alert>
      )}

      <Grid container spacing={3}>
        <Grid item xs={12} lg={8}>
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                Response Workflow
              </Typography>
              <Stepper activeStep={activeStepIndex} orientation="vertical">
                {steps.map((step, index) => {
                  const stepRevealed = revealed[step.key] || 0;
                  const isCurrent = !isCompleted && index === currentIndex;
                  const isComplete = isCompleted || index < currentIndex;
                  return (
                    <Step key={step.key} completed={isComplete}>
                      <StepLabel
                        icon={isComplete ? <CheckCircle /> : <RadioButtonUnchecked />}
                      >
                        <Typography variant="h6">
                          {index + 1}. {step.title}
                        </Typography>
                      </StepLabel>
                      <StepContent>
                        {isCurrent ? (
                          <Box>
                            <Typography variant="subtitle2" gutterBottom>
                              Tasks ({checkedTasks}/{totalTasks} checked)
                            </Typography>
                            {step.tasks.map((task, taskIndex) => {
                              const taskKey = `${step.key}:${taskIndex}`;
                              return (
                                <FormControlLabel
                                  key={taskKey}
                                  sx={{ display: 'flex', alignItems: 'flex-start', mb: 0.5 }}
                                  control={
                                    <Checkbox
                                      checked={Boolean(taskChecks[taskKey])}
                                      onChange={(event) => handleTaskToggle(taskKey, event.target.checked)}
                                      size="small"
                                    />
                                  }
                                  label={<Typography variant="body2">{task}</Typography>}
                                />
                              );
                            })}

                            {stepRevealed > 0 && (
                              <Box sx={{ mt: 2 }}>
                                {step.hints.slice(0, stepRevealed).map((hint, hintIndex) => (
                                  <Alert key={hintIndex} severity="info" icon={<Lightbulb />} sx={{ mb: 1 }}>
                                    <Typography variant="body2">{hint}</Typography>
                                  </Alert>
                                ))}
                              </Box>
                            )}

                            <Divider sx={{ my: 2 }} />
                            <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                              <Button
                                variant="contained"
                                onClick={handleCompleteStep}
                                disabled={submitting}
                                startIcon={<CheckCircle />}
                              >
                                {submitting ? 'Saving...' : index === steps.length - 1 ? 'Complete Drill' : `Complete ${step.title}`}
                              </Button>
                              <Button
                                variant="outlined"
                                onClick={handleUseHint}
                                disabled={usingHint || !canRevealMore}
                                startIcon={<HelpOutline />}
                              >
                                {canRevealMore
                                  ? `Use Hint (${hintsForCurrentStep.length - revealedForCurrentStep} left, penalty applies)`
                                  : 'No Hints Left'}
                              </Button>
                            </Box>
                          </Box>
                        ) : (
                          <Typography variant="body2" color="text.secondary">
                            {step.tasks.length} tasks{isComplete ? ' — completed' : ' — available after the previous step'}
                          </Typography>
                        )}
                      </StepContent>
                    </Step>
                  );
                })}
              </Stepper>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} lg={4}>
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                Progress Summary
              </Typography>
              <Typography variant="body2" color="text.secondary">
                Step {Math.min(currentIndex + 1, steps.length)} of {steps.length}: {isCompleted ? 'Completed' : currentStep?.title}
              </Typography>
              <LinearProgress
                variant="determinate"
                value={(activeStepIndex / steps.length) * 100}
                sx={{ mt: 1, mb: 2, height: 8, borderRadius: 4 }}
              />
              <List dense>
                <ListItem disableGutters>
                  <ListItemText primary="Scenario" secondary={scenario.title} />
                </ListItem>
                <ListItem disableGutters>
                  <ListItemText primary="Status" secondary={attempt.status} />
                </ListItem>
                <ListItem disableGutters>
                  <ListItemText primary="Current score" secondary={`${attempt.score} / ${attempt.maxScore}`} />
                </ListItem>
                <ListItem disableGutters>
                  <ListItemText primary="Hints used" secondary={attempt.hintsUsed} />
                </ListItem>
              </List>
              <Button
                fullWidth
                variant="outlined"
                startIcon={<ArrowBack />}
                onClick={() => navigate('/scenarios')}
                sx={{ mb: 1 }}
              >
                Back to Scenarios
              </Button>
              <Button
                fullWidth
                variant="text"
                onClick={() => navigate(`/scenarios/${scenario._id}`)}
              >
                View Scenario Details
              </Button>
            </CardContent>
          </Card>
        </Grid>
      </Grid>
    </Box>
  );
};

export default IncidentResponse;
