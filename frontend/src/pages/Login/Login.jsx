import React, { useState } from 'react';
import {
  Box,
  TextField,
  Button,
  Typography,
  Link,
  Alert,
  CircularProgress,
  InputAdornment,
  Stack,
} from '@mui/material';
import { Link as RouterLink, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import toast from 'react-hot-toast';
import { useAuth } from '../../contexts/AuthContext';

const SANS = "'IBM Plex Sans', 'Helvetica Neue', Arial, sans-serif";
const MONO = "'IBM Plex Mono', ui-monospace, SFMono-Regular, Menlo, monospace";

const PHASES = [
  ['01', 'Identification', 'Scope'],
  ['02', 'Containment', 'Stop spread'],
  ['03', 'Eradication', 'Remove'],
  ['04', 'Recovery', 'Restore'],
  ['05', 'Lessons learned', 'Review'],
];

const fieldSx = {
  '& .MuiFilledInput-root': {
    bgcolor: '#ffffff',
    borderRadius: 0,
    fontFamily: SANS,
    fontSize: '0.95rem',
    color: '#161616',
    '&.Mui-focused': { bgcolor: '#ffffff' },
    '&:before': { borderBottom: '2px solid #c6c6c6', left: 0, right: 0 },
    '&:hover:not(.Mui-disabled):before': { borderBottom: '2px solid #525252' },
    '&:after': { borderBottom: '2px solid #0f62fe', left: 0, right: 0 },
  },
  '& .MuiFilledInput-input': { px: 2, pt: 2.25, pb: 1.25 },
  '& .MuiInputLabel-root': {
    color: '#525252',
    fontFamily: SANS,
    fontSize: '0.9rem',
    '&.Mui-focused': { color: '#0f62fe' },
  },
  '& .MuiFormHelperText-root': { fontFamily: SANS, mx: 0, mt: 0.75 },
};

const monoLabel = {
  fontFamily: MONO,
  fontSize: '0.6875rem',
  letterSpacing: '0.1em',
  textTransform: 'uppercase',
  color: '#525252',
};

const Login = () => {
  const { login, startDemo, busy, error } = useAuth();
  const navigate = useNavigate();
  const [showPassword, setShowPassword] = useState(false);
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm();

  const onSubmit = async (data) => {
    try {
      await login(data);
      toast.success('Login successful!');
      navigate('/dashboard');
    } catch (error) {
      toast.error(error.message || 'Login failed');
    }
  };

  const onDemo = async () => {
    try {
      await startDemo();
      toast.success('Guest demo started');
      navigate('/dashboard');
    } catch (error) {
      toast.error(error.message || 'Could not start the demo');
    }
  };

  return (
    <Box
      sx={{
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        bgcolor: '#ffffff',
        fontFamily: SANS,
      }}
    >
      {/* Masthead */}
      <Box
        component="header"
        sx={{
          height: 48,
          px: { xs: 2, sm: 4, md: 6 },
          bgcolor: '#161616',
          color: '#f4f4f4',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexShrink: 0,
        }}
      >
        <Stack direction="row" spacing={1.5} alignItems="center">
          <Box
            sx={{
              width: 24,
              height: 24,
              bgcolor: '#0f62fe',
              color: '#ffffff',
              display: 'grid',
              placeItems: 'center',
              fontFamily: MONO,
              fontSize: '0.6875rem',
              fontWeight: 600,
              letterSpacing: '0.02em',
            }}
          >
            IR
          </Box>
          <Typography
            sx={{
              fontFamily: MONO,
              fontSize: '0.75rem',
              letterSpacing: '0.14em',
              textTransform: 'uppercase',
              fontWeight: 500,
            }}
          >
            Drill Range
          </Typography>
        </Stack>
        <Typography
          sx={{
            display: { xs: 'none', sm: 'block' },
            fontFamily: MONO,
            fontSize: '0.6875rem',
            letterSpacing: '0.1em',
            textTransform: 'uppercase',
            color: '#c6c6c6',
          }}
        >
          Incident response training
        </Typography>
      </Box>

      <Box
        component="main"
        sx={{
          flex: 1,
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', md: '1.2fr 0.8fr' },
        }}
      >
        {/* Left: editorial intro and response sequence */}
        <Box
          sx={{
            px: { xs: 3, sm: 6, md: 8, lg: 10 },
            py: { xs: 5, sm: 7, md: 8 },
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
            bgcolor: '#ffffff',
          }}
        >
          <Box sx={{ maxWidth: 660 }}>
            <Typography
              sx={{
                ...monoLabel,
                color: '#0f62fe',
                fontWeight: 500,
                mb: 2.5,
              }}
            >
              Five drills · Server-graded · Full debrief
            </Typography>

            <Typography
              component="h1"
              sx={{
                fontFamily: SANS,
                fontWeight: 300,
                fontSize: { xs: '2.5rem', sm: '3.25rem', md: '3.75rem' },
                lineHeight: 1.1,
                letterSpacing: '-0.01em',
                color: '#161616',
                maxWidth: 620,
              }}
            >
              Read the alert. Make the call.{' '}
              <Box component="span" sx={{ color: '#0f62fe', fontWeight: 400 }}>
                Get graded.
              </Box>
            </Typography>

            <Typography
              sx={{
                mt: 3,
                maxWidth: 560,
                color: '#525252',
                fontSize: '1rem',
                lineHeight: 1.6,
              }}
            >
              Investigate realistic incidents built from IDS alerts, syslog, packet captures and
              EDR detections. Every phase is scored on the server, and every run ends with a
              full debrief.
            </Typography>

            <Box sx={{ display: { xs: 'none', md: 'block' }, mt: { xs: 4, md: 6 }, maxWidth: 560 }}>
              <Typography sx={{ ...monoLabel, mb: 1 }}>Response sequence</Typography>
              <Box sx={{ borderTop: '1px solid #e0e0e0' }}>
                {PHASES.map(([num, name, hint]) => (
                  <Box
                    key={num}
                    sx={{
                      display: 'grid',
                      gridTemplateColumns: '36px 1fr auto',
                      alignItems: 'center',
                      gap: 2,
                      height: 38,
                      borderBottom: '1px solid #e0e0e0',
                      fontFamily: MONO,
                      fontSize: '0.75rem',
                    }}
                  >
                    <Box component="span" sx={{ color: '#0f62fe', fontWeight: 500 }}>
                      {num}
                    </Box>
                    <Box
                      component="span"
                      sx={{
                        textTransform: 'uppercase',
                        letterSpacing: '0.08em',
                        color: '#161616',
                        fontWeight: 500,
                      }}
                    >
                      {name}
                    </Box>
                    <Box
                      component="span"
                      sx={{
                        textTransform: 'uppercase',
                        letterSpacing: '0.08em',
                        color: '#6f6f6f',
                        fontSize: '0.6875rem',
                      }}
                    >
                      {hint}
                    </Box>
                  </Box>
                ))}
              </Box>
            </Box>
          </Box>
        </Box>

        {/* Right: sign-in panel */}
        <Box
          component="section"
          aria-label="Sign in"
          sx={{
            bgcolor: '#f4f4f4',
            px: { xs: 3, sm: 5, md: 6 },
            py: { xs: 5, sm: 7, md: 8 },
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            borderLeft: { md: '1px solid #e0e0e0' },
            borderTop: { xs: '1px solid #e0e0e0', md: 'none' },
          }}
        >
          <Box sx={{ width: '100%', maxWidth: 384 }}>
            <Typography sx={{ ...monoLabel, mb: 1.5 }}>Account access</Typography>
            <Typography
              component="h2"
              sx={{
                fontFamily: SANS,
                fontSize: '1.75rem',
                lineHeight: 1.2,
                fontWeight: 400,
                color: '#161616',
              }}
            >
              Sign in
            </Typography>
            <Typography sx={{ mt: 1, mb: 3.5, color: '#525252', fontSize: '0.9rem', lineHeight: 1.5 }}>
              Use your account, or start a guest demo with no personal data.
            </Typography>

            {error && (
              <Alert
                severity="error"
                sx={{
                  mb: 3,
                  borderRadius: 0,
                  borderLeft: '4px solid #da1e28',
                  bgcolor: '#fff1f1',
                  color: '#161616',
                  fontFamily: SANS,
                  '& .MuiAlert-icon': { color: '#da1e28' },
                }}
              >
                {error}
              </Alert>
            )}

            <Box component="form" onSubmit={handleSubmit(onSubmit)} noValidate>
              <Stack spacing={2}>
                <TextField
                  fullWidth
                  id="username"
                  label="Username"
                  variant="filled"
                  autoFocus
                  autoComplete="username"
                  sx={fieldSx}
                  {...register('username', {
                    required: 'Username is required',
                    minLength: {
                      value: 3,
                      message: 'Username must be at least 3 characters',
                    },
                  })}
                  error={!!errors.username}
                  helperText={errors.username?.message}
                />
                <TextField
                  fullWidth
                  id="password"
                  label="Password"
                  type={showPassword ? 'text' : 'password'}
                  variant="filled"
                  autoComplete="current-password"
                  sx={fieldSx}
                  InputProps={{
                    endAdornment: (
                      <InputAdornment position="end">
                        <Box
                          component="button"
                          type="button"
                          onClick={() => setShowPassword(!showPassword)}
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                          sx={{
                            border: 0,
                            bgcolor: 'transparent',
                            cursor: 'pointer',
                            fontFamily: MONO,
                            fontSize: '0.6875rem',
                            letterSpacing: '0.08em',
                            textTransform: 'uppercase',
                            color: '#0f62fe',
                            p: 0.5,
                            '&:hover': { color: '#0043ce', textDecoration: 'underline' },
                            '&:focus-visible': { outline: '2px solid #0f62fe', outlineOffset: 2 },
                          }}
                        >
                          {showPassword ? 'Hide' : 'Show'}
                        </Box>
                      </InputAdornment>
                    ),
                  }}
                  {...register('password', {
                    required: 'Password is required',
                  })}
                  error={!!errors.password}
                  helperText={errors.password?.message}
                />
              </Stack>

              <Button
                type="submit"
                fullWidth
                disabled={busy}
                sx={{
                  mt: 3.5,
                  height: 48,
                  borderRadius: 0,
                  px: 2,
                  display: 'flex',
                  justifyContent: 'space-between',
                  bgcolor: '#0f62fe',
                  color: '#ffffff',
                  fontFamily: SANS,
                  fontSize: '0.95rem',
                  fontWeight: 500,
                  textTransform: 'none',
                  boxShadow: 'none',
                  '&:hover': { bgcolor: '#0353e9', boxShadow: 'none' },
                  '&:active': { bgcolor: '#002d9c' },
                  '&.Mui-disabled': { bgcolor: '#c6c6c6', color: '#6f6f6f' },
                  '&:focus-visible': { outline: '2px solid #0f62fe', outlineOffset: 2 },
                }}
              >
                <span>{busy ? 'Signing in…' : 'Sign in'}</span>
                {busy ? (
                  <CircularProgress size={18} sx={{ color: '#ffffff' }} />
                ) : (
                  <Box component="span" aria-hidden="true" sx={{ fontSize: '1.1rem', lineHeight: 1 }}>
                    →
                  </Box>
                )}
              </Button>

              <Box
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 1.5,
                  my: 2.5,
                  color: '#525252',
                }}
              >
                <Box sx={{ flex: 1, height: '1px', bgcolor: '#c6c6c6' }} />
                <Typography component="span" sx={{ ...monoLabel, color: '#525252' }}>
                  or
                </Typography>
                <Box sx={{ flex: 1, height: '1px', bgcolor: '#c6c6c6' }} />
              </Box>

              <Button
                type="button"
                fullWidth
                onClick={onDemo}
                disabled={busy}
                sx={{
                  height: 48,
                  borderRadius: 0,
                  border: '1px solid #0f62fe',
                  bgcolor: 'transparent',
                  color: '#0f62fe',
                  fontFamily: SANS,
                  fontSize: '0.95rem',
                  fontWeight: 500,
                  textTransform: 'none',
                  '&:hover': { bgcolor: '#edf5ff', borderColor: '#0f62fe' },
                  '&:active': { bgcolor: '#d0e2ff' },
                  '&.Mui-disabled': { borderColor: '#c6c6c6', color: '#6f6f6f' },
                  '&:focus-visible': { outline: '2px solid #0f62fe', outlineOffset: 2 },
                }}
              >
                Start the free guest demo
              </Button>
              <Typography
                sx={{
                  ...monoLabel,
                  mt: 1.5,
                  textAlign: 'center',
                  color: '#6f6f6f',
                  fontSize: '0.625rem',
                }}
              >
                No account · no email · no personal data
              </Typography>

              <Box
                sx={{
                  mt: 4,
                  pt: 2.5,
                  borderTop: '1px solid #c6c6c6',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 2,
                }}
              >
                <Typography component="span" sx={{ color: '#525252', fontSize: '0.85rem' }}>
                  New here?
                </Typography>
                <Link
                  component={RouterLink}
                  to="/register"
                  sx={{
                    fontFamily: SANS,
                    fontSize: '0.85rem',
                    fontWeight: 500,
                    color: '#0043ce',
                    textDecoration: 'none',
                    '&:hover': { textDecoration: 'underline' },
                    '&:focus-visible': { outline: '2px solid #0f62fe', outlineOffset: 2 },
                  }}
                >
                  Create an account →
                </Link>
              </Box>
            </Box>
          </Box>
        </Box>
      </Box>

      {/* Footer */}
      <Box
        component="footer"
        sx={{
          px: { xs: 2, sm: 4, md: 6 },
          py: 1.5,
          borderTop: '1px solid #e0e0e0',
          display: 'flex',
          justifyContent: 'space-between',
          gap: 2,
          bgcolor: '#ffffff',
        }}
      >
        <Typography sx={{ ...monoLabel, fontSize: '0.625rem' }}>
          5 scenarios · 5 phases · server-graded
        </Typography>
        <Typography sx={{ ...monoLabel, fontSize: '0.625rem', display: { xs: 'none', sm: 'block' } }}>
          PostgreSQL · MongoDB · Socket.IO
        </Typography>
      </Box>
    </Box>
  );
};

export default Login;
