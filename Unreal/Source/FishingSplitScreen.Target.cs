using UnrealBuildTool;
using System.Collections.Generic;

public class FishingSplitScreenTarget : TargetRules
{
    public FishingSplitScreenTarget(TargetInfo Target) : base(Target)
    {
        Type = TargetType.Game;
        DefaultBuildSettings = BuildSettingsVersion.Latest;
        IncludeOrderVersion = EngineIncludeOrderVersion.Latest;
        ExtraModuleNames.Add("FishingSplitScreen");
    }
}
