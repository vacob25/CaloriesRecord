import { createBrowserRouter, Navigate } from 'react-router-dom'

import { AddMealScreen } from '../features/add-meal/AddMealScreen'
import { CoachProgramScreen } from '../features/coach/CoachProgramScreen'
import { CoachProgramsScreen } from '../features/coach/CoachProgramsScreen'
import { ExerciseFormScreen } from '../features/gym/ExerciseFormScreen'
import { ExerciseScreen } from '../features/gym/ExerciseScreen'
import { ExercisesScreen } from '../features/gym/ExercisesScreen'
import { GymHome } from '../features/gym-mode/GymHome'
import { GymLayout } from '../features/gym-mode/GymLayout'
import { GymSettingsScreen } from '../features/gym-mode/GymSettingsScreen'
import { ProgressScreen } from '../features/gym-mode/ProgressScreen'
import { SessionScreen } from '../features/gym/SessionScreen'
import { SessionsScreen } from '../features/gym/SessionsScreen'
import { StartSessionScreen } from '../features/gym/StartSessionScreen'
import { PlanDayScreen } from '../features/gym/PlanDayScreen'
import { PlanFormScreen } from '../features/gym/PlanFormScreen'
import { PlanScreen } from '../features/gym/PlanScreen'
import { PlansScreen } from '../features/gym/PlansScreen'
import { LoginScreen } from '../features/auth/LoginScreen'
import { SignupScreen } from '../features/auth/SignupScreen'
import { PrivacyScreen } from '../features/privacy/PrivacyScreen'
import { FoodFormScreen } from '../features/foods/FoodFormScreen'
import { FoodsScreen } from '../features/foods/FoodsScreen'
import { RecipeFormScreen } from '../features/foods/RecipeFormScreen'
import { ProfileScreen } from '../features/profile/ProfileScreen'
import { TodayScreen } from '../features/today/TodayScreen'
import { OnboardingScreen } from '../features/profile/OnboardingScreen'
import { Layout } from './Layout'
import { ProfileGate } from './ProfileGate'
import { RouteError } from './RouteError'
import { ScannerPage, StatsPage, WeightPage } from './lazyPages'
import { PublicOnly, RequireAuth } from './routeGuards'

export const router = createBrowserRouter([
  {
    path: '/login',
    errorElement: <RouteError />,
    element: (
      <PublicOnly>
        <LoginScreen />
      </PublicOnly>
    ),
  },
  {
    path: '/registrati',
    errorElement: <RouteError />,
    element: (
      <PublicOnly>
        <SignupScreen />
      </PublicOnly>
    ),
  },
  // Pubblica: leggibile prima di registrarsi e anche da loggati.
  { path: '/privacy', errorElement: <RouteError />, element: <PrivacyScreen /> },
  {
    path: '/benvenuto',
    errorElement: <RouteError />,
    element: (
      <RequireAuth>
        <OnboardingScreen />
      </RequireAuth>
    ),
  },
  {
    // Modalità Palestra (ADR-096): layout proprio, senza la barra inferiore dell'app.
    path: '/palestra',
    errorElement: <RouteError />,
    element: (
      <RequireAuth>
        <ProfileGate>
          <GymLayout />
        </ProfileGate>
      </RequireAuth>
    ),
    children: [
      { index: true, element: <GymHome /> },
      { path: 'progressi', element: <ProgressScreen /> },
      { path: 'impostazioni', element: <GymSettingsScreen /> },
      { path: 'allenamento/nuovo', element: <StartSessionScreen /> },
      { path: 'allenamento/:id', element: <SessionScreen /> },
      { path: 'allenamenti', element: <SessionsScreen /> },
      { path: 'schede', element: <PlansScreen /> },
      { path: 'schede/nuova', element: <PlanFormScreen /> },
      { path: 'schede/:planId', element: <PlanScreen /> },
      { path: 'schede/:planId/giorno/:dayId', element: <PlanDayScreen /> },
      { path: 'scheda-coach', element: <CoachProgramsScreen /> },
      { path: 'scheda-coach/:id', element: <CoachProgramScreen /> },
      { path: 'esercizi', element: <ExercisesScreen /> },
      { path: 'esercizi/nuovo', element: <ExerciseFormScreen mode="new" /> },
      { path: 'esercizi/:key', element: <ExerciseScreen /> },
      { path: 'esercizi/:key/modifica', element: <ExerciseFormScreen mode="edit" /> },
      { path: '*', element: <Navigate to="/palestra" replace /> },
    ],
  },
  {
    path: '/',
    errorElement: <RouteError />,
    element: (
      <RequireAuth>
        <ProfileGate>
          <Layout />
        </ProfileGate>
      </RequireAuth>
    ),
    children: [
      { index: true, element: <TodayScreen /> },
      { path: 'cibi', element: <FoodsScreen /> },
      { path: 'cibi/nuovo', element: <FoodFormScreen /> },
      { path: 'cibi/ricette/nuova', element: <RecipeFormScreen /> },
      { path: 'cibi/ricette/:id', element: <RecipeFormScreen /> },
      { path: 'cibi/:id', element: <FoodFormScreen /> },
      { path: 'aggiungi', element: <AddMealScreen /> },
      { path: 'aggiungi/scanner', element: <ScannerPage /> },
      { path: 'statistiche', element: <StatsPage /> },
      { path: 'peso', element: <WeightPage /> },
      { path: 'profilo', element: <ProfileScreen /> },
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
])
