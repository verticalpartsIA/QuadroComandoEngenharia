import { createContext, useContext } from 'react'
import { request } from './data'

export const WorkspaceRequest = createContext(request)
export const useWorkspaceRequest = () => useContext(WorkspaceRequest)
