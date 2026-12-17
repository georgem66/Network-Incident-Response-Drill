import React, { useCallback, useEffect, useMemo, useState } from 'react';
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
  Cancel,
  EmojiEvents,
  HelpOutline,
  Lightbulb,
  RadioButtonUnchecked,
  Refresh,
  Timer,
} from '@mui/icons-material';
import toast from 'react-hot-toast';
import { incidentService } from '../../services/api';
import EvidenceLocker from '../../components/EvidenceLocker/EvidenceLocker';

const STEP_ORDER = ['identification', 'containment', 'eradication', 'recovery', 'lessons_learned'];

const STEP_META = {
  identification: { title: 'Identification' },
  containment: { title: 'Containment' },
  eradication: { title: 'Eradication' },
  recovery: { title: 'Recovery' },
  lessons_learned: { title: 'Lessons Learned' },
};

const IOC_GROUPS = [
  ['ipAddresses', 'IP addresses'],
  ['domains', 'Domains'],
  ['fileHashes', 'File hashes'],
  ['suspiciousQueries', 'Suspicious queries'],
  ['userAgents', 'User agents'],
];

const formatTime = (totalSeconds) => {
  const safe = Math.max(0, Number(totalSeconds) || 0);
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
};

const StepReview = ({ result, stepNumber, title, objective }) => (
  <Box>
    <Typography variant="h6" gutterBottom>{stepNumber}. {title}</Typography>
    {objective && (
      <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>{objective}</Typography>
    )}
    <Alert
      severity={result.earned === result.max ? 'success' : result.earned > 0 ? 'warning' : 'error'}
      sx={{ mb: 1.5 }}
    >
      Graded on the server: <strong>{result.earned}/{result.max} points</strong>
      {result.missed && result.missed.length > 0 && (
        <> · missed {result.missed.length} correct action{result.missed.length === 1 ? '' : 's'}</>
      )}
      {result.wrongSelected && result.wrongSelected.length > 0 && (
        <> · {result.wrongSelected.length} wrong action{result.wrongSelected.length === 1 ? '' : 's'} selected</>
      )}
    </Alert>

    {(result.selectedActions || []).length > 0 && (
      <>
        <Typography variant="subtitle2" gutterBottom>Your selections</Typography>
        <List dense disablePadding sx={{ mb: 1 }}>
          {result.selectedActions.map((action) => (
            <ListItem key={action.id} disableGutters sx={{ py: 0.25 }}>
              {action.correct ? (
                <CheckCircle color="success" fontSize="small" sx={{ mr: 1 }} />
              ) : (
                <Cancel color="error" fontSize="small" sx={{ mr: 1 }} />
              )}
              <ListItemText primary={action.label} primaryTypographyProps={{ variant: 'body2' }} />
            </ListItem>
          ))}
        </List>
      </>
    )}

    {result.missed && result.missed.length > 0 && (
      <>
        <Typography variant="subtitle2" gutterBottom>Correct actions you missed</Typography>
        <List dense disablePadding sx={{ mb: 1 }}>
          {(result.correctActions || [])
            .filter((action) => result.missed.includes(action.id))
            .map((action) => (
              <ListItem key={action.id} disableGutters sx={{ py: 0.25 }}>
                <CheckCircle color="disabled" fontSize="small" sx={{ mr: 1 }} />
                <ListItemText primary={action.label} primaryTypographyProps={{ variant: 'body2' }} />
              </ListItem>
            ))}
        </List>
      </>
    )}

    {result.explanation && (
      <Alert severity="info" icon={<Lightbulb />}>
        <Typography variant="subtitle2">Debrief</Typography>
        <Typography variant="body2">{result.explanation}</Typography>
      </Alert>
    )}
  </Box>
);

const IncidentResponse = () => {
  const { attemptId } = useParams();
  const navigate = useNavigate();
  const [attempt, setAttempt] = useState(null);
  const [scenario, setScenario] = useState(null);
  const [hintsRevealed, setHintsRevealed] = useState({});
  const [debrief, setDebrief] = useState(null);
  const [selected, setSelected] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [usingHint, setUsingHint] = useState(false);
  const [elapsed, setElapsed] = useState(0);

  const loadAttempt = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await incidentService.getById(attemptId);
      const data = response.data.data;
      setAttempt(data.attempt);
      setScenario(data.scenario);
      setHintsRevealed(data.hintsRevealed || {});
      setDebrief(data.debrief || null);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load incident response data');
    } finally {
      setLoading(false);
    }
  }, [attemptId]);

  useEffect(() => {
    if (attemptId) loadAttempt();
  }, [attemptId, loadAttempt]);

  const isCompleted = attempt?.status === 'completed';

  useEffect(() => {
    setSelected([]);
  }, [attempt?.currentStep, attempt?.status]);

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

  const resultsByStep = useMemo(() => {
    const map = {};
    for (const result of attempt?.stepResults || []) {
      map[result.step] = result;
    }
    return map;
  }, [attempt]);

  const currentStepKey = attempt?.currentStep || 'identification';
  const currentIndex = Math.max(0, STEP_ORDER.indexOf(currentStepKey));
  const currentStepConfig = scenario?.responseSteps?.[currentStepKey] || { objective: '', actions: [], hintCount: 0 };

  const toggleAction = (actionId) => {
    setSelected((prev) =>
      prev.includes(actionId) ? prev.filter((id) => id !== actionId) : [...prev, actionId]
    );
  };

  const handleSubmit = async () => {
    if (submitting || selected.length === 0) return;
    setSubmitting(true);
    try {
      const response = await incidentService.submitStep(attemptId, {
        step: currentStepKey,
        selectedActionIds: selected,
      });
      const { attempt: updated, result, nextStep } = response.data.data;
      setAttempt(updated);
      setSelected([]);
      if (updated.status === 'completed') {
        toast.success(`Drill complete — ${updated.score}/${updated.maxScore} points`);
        await loadAttempt();
      } else {
        toast.success(`${STEP_META[currentStepKey].title}: +${result.earned}/${result.max} points`);
        if (nextStep) {
          toast(`Next phase: ${STEP_META[nextStep].title}`, { icon: 'ℹ️' });
        }
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to submit step');
      if (err.response?.status === 409) {
        loadAttempt();
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleUseHint = async () => {
    if (usingHint || isCompleted) return;
    const revealed = hintsRevealed[currentStepKey] || [];
    if (revealed.length >= currentStepConfig.hintCount) {
      toast('No more hints for this phase');
      return;
    }
    setUsingHint(true);
    try {
      const response = await incidentService.useHint(attemptId, currentStepKey);
      const { attempt: updated, hint, penalty } = response.data.data;
      setAttempt(updated);
      setHintsRevealed((prev) => ({
        ...prev,
        [currentStepKey]: [...(prev[currentStepKey] || []), hint],
      }));
      toast.success(`Hint revealed (-${penalty} points)`);
    } catch (err) {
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

  const activeStepIndex = isCompleted ? STEP_ORDER.length : currentIndex;
  const revealedForStep = hintsRevealed[currentStepKey] || [];
  const canRevealMore = revealedForStep.length < (currentStepConfig.hintCount || 0);
  const iocEntries = debrief?.indicatorsOfCompromise
    ? IOC_GROUPS.filter(([key]) => (debrief.indicatorsOfCompromise[key] || []).length > 0)
    : [];

  return (
    <Box>
      <Paper sx={{ p: 2, mb: 3 }}>
        <Grid container alignItems="center" spacing={2}>
          <Grid item xs={12} md={7}>
            <Typography variant="h5">
              Incident Response: {scenario.title}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Review the evidence, select every action that applies to the current phase, then submit.
              Wrong picks reduce the score and hints cost points.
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
          Drill complete. Final score: <strong>{attempt.score}/{attempt.maxScore}</strong> in{' '}
          {formatTime(attempt.timeTaken)} with {attempt.hintsUsed} hint{attempt.hintsUsed === 1 ? '' : 's'} used
          {attempt.speedBonus > 0 ? ` and a +${attempt.speedBonus} speed bonus.` : '.'}
        </Alert>
      )}

      <Grid container spacing={3}>
        <Grid item xs={12} lg={7}>
          <Card sx={{ mb: 3 }}>
            <CardContent>
              <Typography variant="h6" gutterBottom>Response Workflow</Typography>
              <Stepper activeStep={activeStepIndex} orientation="vertical">
                {STEP_ORDER.map((stepKey, index) => {
                  const config = scenario.responseSteps?.[stepKey] || { objective: '', actions: [], hintCount: 0 };
                  const result = resultsByStep[stepKey];
                  const isCurrent = !isCompleted && index === currentIndex;
                  return (
                    <Step key={stepKey} completed={Boolean(result)}>
                      <StepLabel icon={result ? <CheckCircle /> : <RadioButtonUnchecked />}>
                        <Typography variant="h6">{index + 1}. {STEP_META[stepKey].title}</Typography>
                      </StepLabel>
                      <StepContent>
                        {result ? (
                          <StepReview
                            result={result}
                            stepNumber={index + 1}
                            title={STEP_META[stepKey].title}
                            objective={config.objective}
                          />
                        ) : isCurrent ? (
                          <Box>
                            <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
                              {config.objective}
                            </Typography>
                            <Typography variant="subtitle2" gutterBottom>
                              Select all actions that apply ({selected.length} selected)
                            </Typography>
                            {config.actions.map((action) => (
                              <FormControlLabel
                                key={action.id}
                                sx={{ display: 'flex', alignItems: 'flex-start', mb: 0.5, ml: 0 }}
                                control={
                                  <Checkbox
                                    checked={selected.includes(action.id)}
                                    onChange={() => toggleAction(action.id)}
                                    size="small"
                                    sx={{ mt: -0.25 }}
                                  />
                                }
                                label={<Typography variant="body2">{action.label}</Typography>}
                              />
                            ))}

                            {revealedForStep.length > 0 && (
                              <Box sx={{ mt: 2 }}>
                                {revealedForStep.map((hint, hintIndex) => (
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
                                onClick={handleSubmit}
                                disabled={submitting || selected.length === 0}
                                startIcon={<CheckCircle />}
                              >
                                {submitting
                                  ? 'Grading...'
                                  : index === STEP_ORDER.length - 1
                                    ? 'Submit Final Phase'
                                    : `Submit ${STEP_META[stepKey].title} Answers`}
                              </Button>
                              <Button
                                variant="outlined"
                                onClick={handleUseHint}
                                disabled={usingHint || !canRevealMore}
                                startIcon={<HelpOutline />}
                              >
                                {canRevealMore
                                  ? `Use Hint (${(config.hintCount || 0) - revealedForStep.length} left, penalty applies)`
                                  : 'No Hints Left'}
                              </Button>
                            </Box>
                          </Box>
                        ) : (
                          <Typography variant="body2" color="text.secondary">
                            {config.actions.length} decision options · {config.hintCount} hints · unlocked after the previous phase
                          </Typography>
                        )}
                      </StepContent>
                    </Step>
                  );
                })}
              </Stepper>
            </CardContent>
          </Card>

          {isCompleted && debrief && (
            <Card sx={{ mb: 3 }}>
              <CardContent>
                <Typography variant="h6" gutterBottom>Debrief: Indicators of Compromise</Typography>
                {iocEntries.length === 0 ? (
                  <Typography variant="body2" color="text.secondary">No additional indicators recorded for this scenario.</Typography>
                ) : (
                  <List dense>
                    {iocEntries.map(([key, label]) => (
                      <ListItem key={key} alignItems="flex-start" disableGutters>
                        <ListItemText
                          primary={label}
                          secondary={debrief.indicatorsOfCompromise[key].join(', ')}
                          primaryTypographyProps={{ variant: 'body2', fontWeight: 600 }}
                          secondaryTypographyProps={{ variant: 'body2', sx: { wordBreak: 'break-word' } }}
                        />
                      </ListItem>
                    ))}
                  </List>
                )}
              </CardContent>
            </Card>
          )}
        </Grid>

        <Grid item xs={12} lg={5}>
          <Card sx={{ mb: 3 }}>
            <CardContent>
              <EvidenceLocker evidence={scenario.evidence || []} />
            </CardContent>
          </Card>

          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>Progress Summary</Typography>
              <Typography variant="body2" color="text.secondary">
                Phase {Math.min(currentIndex + 1, STEP_ORDER.length)} of {STEP_ORDER.length}:{' '}
                {isCompleted ? 'Completed' : STEP_META[currentStepKey].title}
              </Typography>
              <LinearProgress
                variant="determinate"
                value={(activeStepIndex / STEP_ORDER.length) * 100}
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
                  <ListItemText primary="Score" secondary={`${attempt.score} / ${attempt.maxScore}`} />
                </ListItem>
                <ListItem disableGutters>
                  <ListItemText primary="Hints used" secondary={attempt.hintsUsed} />
                </ListItem>
                <ListItem disableGutters>
                  <ListItemText
                    primary="Speed bonus"
                    secondary={`${scenario.scoringCriteria?.speedBonus ?? 0} points within ${scenario.estimatedCompletionTime} min`}
                  />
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
