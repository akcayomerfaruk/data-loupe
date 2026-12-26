import { createBrowserRouter } from 'react-router-dom'
import { AppShell } from './AppShell'
import { DatasetRoute } from './DatasetRoute'
import { RootError } from './RootError'
import {
  DatasetsScreen,
  HomeScreen,
  PrivacyScreen,
  UnknownAddressScreen,
  WelcomeScreen,
} from './StandaloneScreens'

export const createRouter = () =>
  createBrowserRouter([
    {
      element: <AppShell />,
      errorElement: <RootError />,
      children: [
        { path: '/', element: <HomeScreen /> },
        { path: '/welcome', element: <WelcomeScreen /> },
        { path: '/datasets', element: <DatasetsScreen /> },
        { path: '/datasets/:datasetId/*', element: <DatasetRoute /> },
        { path: '/privacy', element: <PrivacyScreen /> },
        { path: '*', element: <UnknownAddressScreen /> },
      ],
    },
  ])
