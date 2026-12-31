import {createContext,useContext} from 'react'
import type {SearchOption} from './SearchList.tsx'
type DetailSource = 'routine' | 'workout'
export const SearchDetailContext=createContext<((option:Pick<SearchOption, 'exerciseId' | 'name'>, trigger:HTMLButtonElement, source?: DetailSource)=>void)|null>(null)
export const useExerciseDetails=()=>useContext(SearchDetailContext)
