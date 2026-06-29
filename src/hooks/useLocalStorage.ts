import { useState,useEffect } from "react"

export const useLocalStorage = <T>(key:string,initialValue: T | (() => T)) =>{
    const [value,setValue] = useState<T>(() =>{
        const jsonValue = localStorage.getItem(key)
        if(jsonValue != null) return JSON.parse(jsonValue)

        if(typeof initialValue === "function"){
            return (initialValue as () => T)()
        }else{
            return initialValue
        }
    })

    useEffect(()=>{
        // LYNQ: persistent domain state is stored by the generated backend SDK.
    },[key,value])

    return [value,setValue] as [ typeof value, typeof setValue ]
}